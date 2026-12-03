// Le mode démo, pour une instance de test (la « bêta »).
//
// Avec LOOKOUT_DEMO=1, on n'a pas besoin de se connecter : tout visiteur
// sans session est connecté au premier compte admin (créé s'il n'existe pas).
// Pratique pour essayer une nouvelle version sans retenir un mot de passe.
//
// Double verrou, pour que ça ne s'active jamais sur une vraie instance :
// la variable ne suffit pas, il faut aussi que l'image ait été construite
// sur le canal « edge » (l'image :edge, voir le Dockerfile). Une image
// :latest ignore LOOKOUT_DEMO, même posée par erreur.

import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { getDb, getSetting, userById, type User } from './db.js'

// Le canal est écrit dans un fichier au moment de construire l'image :
// une variable d'environnement ne peut pas le changer.
// Sans ce fichier (lancement depuis les sources), on est en développement.
function readChannel(): string {
  try {
    return readFileSync(new URL('../CHANNEL', import.meta.url), 'utf8').trim() || 'stable'
  } catch {
    return process.env.NODE_ENV === 'production' ? 'stable' : 'dev'
  }
}

export const CHANNEL = readChannel()
const ASKED = process.env.LOOKOUT_DEMO === '1'
export const DEMO = ASKED && (CHANNEL === 'edge' || CHANNEL === 'preview' || CHANNEL === 'dev')

let demoId: number | null = null
let demoLogin = ''

// Le premier admin de la base, créé s'il n'y en a aucun.
// Son mot de passe ne peut jamais servir : on est connecté d'office.
function pickDemo(version: string): User | null {
  const db = getDb()
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get() as { id: number } | undefined
  let id = admin?.id
  if (id === undefined) {
    const r = db
      .prepare('INSERT INTO users (name, login, pass_hash, role, lang, must_change, created_at, seen_version) VALUES (?, ?, ?, ?, ?, 0, ?, ?)')
      .run('Démo', 'demo', 'demo$' + randomBytes(24).toString('base64url'), 'admin', getSetting('default_lang', 'fr'), new Date().toISOString(), version)
    id = Number(r.lastInsertRowid)
  }
  const u = userById(id) ?? null
  demoId = u?.id ?? null
  demoLogin = u?.login ?? ''
  return u
}
let demoVersion = ''

// Au démarrage : on choisit (ou on crée) le compte de la démo.
export async function setupDemo(version: string) {
  if (ASKED && !DEMO) {
    console.warn(`LOOKOUT_DEMO ignoré : réservé aux images :edge et :pr-N (canal actuel : ${CHANNEL}).`)
    console.warn(`LOOKOUT_DEMO ignored: only the :edge and :pr-N images allow it (current channel: ${CHANNEL}).`)
  }
  if (!DEMO) return
  demoVersion = version
  const u = pickDemo(version)
  console.warn('==================================================================')
  console.warn(` MODE DÉMO : tout visiteur est connecté en « ${u?.login} » (admin).`)
  console.warn(` DEMO MODE: every visitor is logged in as "${u?.login}" (admin).`)
  console.warn(' Pour une instance de test seulement. / For a test instance only.')
  console.warn('==================================================================')
}

// Le compte à utiliser quand le visiteur n'a pas de session (ou null).
// Après une restauration, la base a changé : le numéro retenu peut viser un
// autre compte, ou plus aucun. On vérifie donc à chaque fois que c'est bien
// le même compte admin, et sinon on en choisit un à nouveau.
export function demoUser(): User | null {
  if (!DEMO) return null
  const u = demoId !== null ? userById(demoId) : undefined
  if (u && u.login === demoLogin && u.role === 'admin') return u
  return pickDemo(demoVersion)
}
