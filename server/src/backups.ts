// Sauvegardes : une copie complète de la base, chaque nuit à 3 h.
// « VACUUM INTO » écrit une copie propre et cohérente, même pendant
// que des gens écrivent.

import { DatabaseSync } from 'node:sqlite'
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DATA_DIR, countUsers, getDb, replaceDbWith } from './db.js'
import { sendOffsite } from './offsite.js'

export const BACKUP_DIR = path.join(DATA_DIR, 'backups')
const KEEP = Number(process.env.BACKUPS_KEPT ?? 30)
const NAME = /^lookout-(\d{4}-\d{2}-\d{2})-(\d{4})(-[a-z]+)?\.db$/

const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`

export function makeBackup(tag = ''): string {
  mkdirSync(BACKUP_DIR, { recursive: true })
  // Deux sauvegardes dans la même minute : on ajoute b, c, d... au nom.
  const base = `lookout-${stamp()}${tag ? '-' + tag : ''}`
  let name = `${base}.db`
  for (let i = 1; existsSync(path.join(BACKUP_DIR, name)); i++) name = `${base}${tag ? '' : '-'}${'abcdefghijklmnopqrstuvwxyz'[i] ?? 'z'}.db`
  // SQLite écrit lui-même le fichier ; les apostrophes sont doublées par prudence.
  getDb().exec(`VACUUM INTO '${path.join(BACKUP_DIR, name).replace(/'/g, "''")}'`)
  prune()
  // Une copie ailleurs (WebDAV), si l'admin l'a réglée. Sauf les copies
  // faites juste avant une restauration : elles restent ici.
  if (!tag || tag === 'manuelle') void sendOffsite(path.join(BACKUP_DIR, name))
  return name
}

// Copie d'un seul compte (fichier .lookout), avant une suppression.
// Chaque compte a son dossier (comptes/<identifiant>/) : on y garde ses
// 10 dernières copies, sans jamais toucher à celles d'un autre compte.
const ACCOUNT_DIR = path.join(BACKUP_DIR, 'comptes')
export function saveAccountCopy(login: string, bytes: Buffer): string {
  const folder = /^\.+$/.test(login) ? `_${login}` : login // « . » et « .. » sont des identifiants permis
  const dir = path.join(ACCOUNT_DIR, folder)
  mkdirSync(dir, { recursive: true })
  const name = `${login}-${stamp()}-${Date.now()}.lookout`
  writeFileSync(path.join(dir, name), bytes)
  const mine = readdirSync(dir)
    .filter((f) => f.endsWith('.lookout'))
    .sort()
    .reverse()
  for (const f of mine.slice(10)) unlinkSync(path.join(dir, f))
  return `backups/comptes/${folder}/${name}`
}

// On ne garde que les plus récentes.
function prune() {
  const files = listBackupFiles()
  for (const f of files.slice(KEEP)) unlinkSync(path.join(BACKUP_DIR, f))
}

function listBackupFiles(): string[] {
  if (!existsSync(BACKUP_DIR)) return []
  // La plus récente en premier
  const time = (f: string) => statSync(path.join(BACKUP_DIR, f)).mtimeMs
  return readdirSync(BACKUP_DIR)
    .filter((f) => NAME.test(f))
    .sort((a, b) => time(b) - time(a))
}

export function listBackups() {
  return listBackupFiles().map((name) => {
    const file = path.join(BACKUP_DIR, name)
    let users: number | null = null
    try {
      const copy = new DatabaseSync(file, { readOnly: true })
      users = (copy.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n
      copy.close()
    } catch {
      /* fichier illisible : on l'affiche quand même */
    }
    return { name, size: statSync(file).size, createdAt: statSync(file).mtime.toISOString(), users, beforeRestore: name.includes('-avantrestauration') }
  })
}

export const latestBackup = (): string | null => {
  const f = listBackupFiles().find((x) => !x.includes('-avantrestauration'))
  return f ? path.join(BACKUP_DIR, f) : null
}

export function backupPath(name: string): string | null {
  if (!NAME.test(name)) return null // empêche « ../../etc/passwd »
  const file = path.join(BACKUP_DIR, name)
  return existsSync(file) ? file : null
}

// Vérifie qu'un fichier est bien une base de Lookout.
export function checkBackupFile(file: string): boolean {
  try {
    const copy = new DatabaseSync(file, { readOnly: true })
    copy.prepare('SELECT id, login, pass_hash FROM users LIMIT 1').all()
    copy.prepare('SELECT user_id, data FROM libraries LIMIT 1').all()
    copy.close()
    return true
  } catch {
    return false
  }
}

// Restaure : on sauvegarde d'abord l'état actuel, au cas où.
export function restoreFrom(file: string): string {
  const safety = makeBackup('avantrestauration')
  replaceDbWith((target) => copyFileSync(file, target))
  return safety
}

// Restaure depuis un fichier envoyé par l'admin.
export function restoreFromUpload(bytes: Buffer): string | null {
  const tmp = path.join(DATA_DIR, 'upload-restore.tmp')
  writeFileSync(tmp, bytes)
  try {
    if (!checkBackupFile(tmp)) return null
    return restoreFrom(tmp)
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
}

// Chaque heure : s'il est 3 h passées et qu'il n'y a pas encore
// de sauvegarde automatique aujourd'hui, on en fait une.
export function scheduleBackups() {
  const check = () => {
    const now = new Date()
    const today = stamp(now).slice(0, 10)
    // Seule une sauvegarde automatique (sans étiquette) compte : une
    // sauvegarde manuelle faite avant 3 h ne remplace pas celle de la nuit.
    const done = listBackupFiles().some((f) => NAME.exec(f)?.[1] === today && !/-(avantrestauration|manuelle)/.test(f))
    if (now.getHours() >= 3 && !done && countUsers() > 0) {
      try {
        console.log('Sauvegarde automatique :', makeBackup())
      } catch (e) {
        console.error('Sauvegarde impossible :', e)
      }
    }
  }
  check()
  setInterval(check, 60 * 60 * 1000).unref()
}

// La dernière sauvegarde automatique (celle de la nuit), pour l'état du serveur.
export function latestAutoBackup(): { name: string; at: string } | null {
  const f = listBackupFiles().find((x) => !NAME.exec(x)?.[3])
  return f ? { name: f, at: statSync(path.join(BACKUP_DIR, f)).mtime.toISOString() } : null
}
