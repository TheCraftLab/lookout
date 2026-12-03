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
import { hashPassword } from './auth.js'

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
export const DEMO = ASKED && (CHANNEL === 'edge' || CHANNEL === 'dev')

let demoId: number | null = null

// Au démarrage : on choisit (ou on crée) le compte de la démo.
export async function setupDemo(version: string) {
  if (ASKED && !DEMO) {
    console.warn(`LOOKOUT_DEMO ignoré : réservé à l'image :edge (canal actuel : ${CHANNEL}).`)
    console.warn(`LOOKOUT_DEMO ignored: only the :edge image allows it (current channel: ${CHANNEL}).`)
  }
  if (!DEMO) return
  const db = getDb()
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get() as { id: number } | undefined
  if (admin) demoId = admin.id
  else {
    // Mot de passe aléatoire jamais affiché : on n'en a pas besoin, on est connecté d'office.
    const r = db
      .prepare('INSERT INTO users (name, login, pass_hash, role, lang, must_change, created_at, seen_version) VALUES (?, ?, ?, ?, ?, 0, ?, ?)')
      .run('Démo', 'demo', await hashPassword(randomBytes(24).toString('base64url')), 'admin', getSetting('default_lang', 'fr'), new Date().toISOString(), version)
    demoId = Number(r.lastInsertRowid)
  }
  const u = userById(demoId)
  console.warn('==================================================================')
  console.warn(` MODE DÉMO : tout visiteur est connecté en « ${u?.login} » (admin).`)
  console.warn(` DEMO MODE: every visitor is logged in as "${u?.login}" (admin).`)
  console.warn(' Pour une instance de test seulement. / For a test instance only.')
  console.warn('==================================================================')
}

// Le compte à utiliser quand le visiteur n'a pas de session (ou null).
export function demoUser(): User | null {
  return DEMO && demoId !== null ? (userById(demoId) ?? null) : null
}
