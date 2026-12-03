// Mots de passe, sessions et protection contre les essais en série.

import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { getDb, publicUser, userById, type User } from './db.js'
import { DEMO, demoUser } from './demo.js'

// ---------- Mots de passe ----------
// On ne garde jamais le mot de passe lui-même, seulement une « empreinte »
// calculée avec scrypt (lent exprès, pour décourager les attaques) et un sel
// aléatoire (deux mots de passe identiques donnent deux empreintes différentes).

const scryptAsync = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  )

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${(await scryptAsync(pw, salt)).toString('base64')}`
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, salt, hash] = stored.split('$')
  if (algo !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64')
  const actual = await scryptAsync(pw, Buffer.from(salt, 'base64'))
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export const MIN_PASSWORD = 10

// Un mot de passe provisoire lisible : 3 groupes de 4 lettres et chiffres.
export function tempPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789' // sans l, 1, o, 0 qu'on confond
  const bytes = randomBytes(12)
  const s = [...bytes].map((b) => chars[b % chars.length]).join('')
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
}

// ---------- Sessions ----------
// Après la connexion, le navigateur garde un « jeton » dans un cookie.
// En base, on ne garde que l'empreinte du jeton : une fuite de la base
// ne permet pas de se faire passer pour quelqu'un.

export const COOKIE = 'lookout_session'
const DAY = 24 * 60 * 60 * 1000
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export function createSession(res: Response, req: Request, userId: number, remember: boolean) {
  const token = randomBytes(32).toString('base64url')
  const ttl = remember ? 30 * DAY : DAY
  getDb().prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, Date.now() + ttl)
  res.cookie(COOKIE, token, {
    httpOnly: true, // invisible pour le JavaScript de la page
    sameSite: 'lax', // pas envoyé par les autres sites
    secure: req.secure, // seulement en HTTPS quand le site est en HTTPS
    path: '/',
    ...(remember ? { maxAge: ttl } : {}),
  })
}

export function destroySession(req: Request, res: Response) {
  const token = readCookie(req, COOKIE)
  if (token) getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token))
  res.clearCookie(COOKIE, { path: '/' })
  // En mode démo, se déconnecter montre l'écran de connexion (pour essayer un
  // autre compte) au lieu de reconnecter aussitôt au compte de la démo.
  if (DEMO) res.cookie(NO_DEMO, '1', { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' })
}

// Mode démo : ce navigateur ne veut plus être connecté d'office.
export const NO_DEMO = 'lookout_nodemo'
export function resumeDemo(res: Response) {
  res.clearCookie(NO_DEMO, { path: '/' })
}

export function destroyUserSessions(userId: number) {
  getDb().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

// Qui est connecté ? (ou null)
export function currentUser(req: Request): User | null {
  const token = readCookie(req, COOKIE)
  // Pas de session : en mode démo, on est connecté d'office (voir demo.ts),
  // sauf si on s'est déconnecté exprès sur ce navigateur.
  const demo = () => (readCookie(req, NO_DEMO) ? null : demoUser())
  if (!token) return demo()
  const row = getDb().prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(sha256(token)) as
    | { user_id: number; expires_at: number }
    | undefined
  if (!row || row.expires_at < Date.now()) return demo()
  return userById(row.user_id) ?? demo()
}

// On ajoute « user » aux requêtes, pour TypeScript.
declare module 'express-serve-static-core' {
  interface Request {
    user?: User
  }
}

// Avec un mot de passe provisoire, on ne peut que lire son profil et
// choisir son vrai mot de passe. Tout le reste attend (même hors de l'appli).
const ALLOWED_BEFORE_CHANGE = new Set(['GET /api/me', 'POST /api/me/password'])

// Les routes qui demandent d'être connecté.
export function requireUser(req: Request, res: Response, next: NextFunction) {
  const user = currentUser(req)
  if (!user) {
    res.status(401).json({ error: 'not_logged_in' })
    return
  }
  if (user.must_change && !ALLOWED_BEFORE_CHANGE.has(`${req.method} ${req.baseUrl}${req.path}`)) {
    res.status(403).json({ error: 'must_change_password' })
    return
  }
  req.user = user
  touch(user)
  next()
}

// Les routes réservées à l'admin.
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireUser(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'admin_only' })
      return
    }
    next()
  })
}

// « Dernière visite », mise à jour au plus une fois par minute.
const lastTouch = new Map<number, number>()
function touch(u: User) {
  if (Date.now() - (lastTouch.get(u.id) ?? 0) < 60_000) return
  lastTouch.set(u.id, Date.now())
  getDb().prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(new Date().toISOString(), u.id)
}

export const me = (u: User) => publicUser(u)

// ---------- Essais ratés ----------
// Après 5 mauvais mots de passe pour un même identifiant (ou une même
// adresse), on bloque 15 minutes.

const failures = new Map<string, { count: number; until: number }>()
const MAX_TRIES = 5
const BLOCK_MS = 15 * 60 * 1000

export function isBlocked(keys: string[]): number {
  let wait = 0
  for (const k of keys) {
    const f = failures.get(k)
    if (f && f.count >= MAX_TRIES && f.until > Date.now()) wait = Math.max(wait, f.until - Date.now())
  }
  return wait
}
export function recordFailure(keys: string[]) {
  for (const k of keys) {
    const f = failures.get(k)
    const fresh = !f || f.until < Date.now()
    failures.set(k, { count: fresh ? 1 : f.count + 1, until: Date.now() + BLOCK_MS })
  }
}
export function clearFailures(keys: string[]) {
  for (const k of keys) failures.delete(k)
}

// Les essais ratés dont le blocage est passé sont oubliés (sinon la liste
// grossirait sans fin, une ligne par identifiant ou adresse essayés).
export function forgetOldFailures(now = Date.now()) {
  for (const [k, f] of failures) if (f.until < now) failures.delete(k)
}
setInterval(() => forgetOldFailures(), 15 * 60 * 1000).unref()

// Nettoyage des sessions expirées, une fois par heure.
setInterval(() => getDb()?.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()), 60 * 60 * 1000).unref()
