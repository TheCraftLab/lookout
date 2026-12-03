// La base de données de Lookout : un seul fichier SQLite (lookout.db).
// SQLite est intégré à Node.js (module node:sqlite) : rien à compiler,
// ça marche pareil sur un PC et sur un Raspberry Pi.

import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { MEDIA_SCHEMA } from './media.js'
import { SHARES_SCHEMA } from './shares.js'
import { COMMENTS_SCHEMA } from './comments.js'

export const DATA_DIR = process.env.DATA_DIR ?? path.resolve('data')
export const DB_FILE = path.join(DATA_DIR, 'lookout.db')

export type Role = 'admin' | 'author'
export type User = {
  id: number
  name: string
  login: string
  pass_hash: string
  role: Role
  lang: string
  must_change: number // 1 = mot de passe provisoire, à changer
  created_at: string
  last_seen: string | null
  email: string // pour « Mot de passe oublié ? » (peut rester vide)
  tour_done: number // 1 = le tutoriel a été vu (ou passé)
  seen_version: string // dernière version dont la fenêtre « Nouveautés » a été vue
}

// Les tables. « IF NOT EXISTS » : on peut relancer sans rien casser.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'author',
  lang TEXT NOT NULL DEFAULT 'fr',
  must_change INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS libraries (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  saved_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

let db: DatabaseSync

export function openDb() {
  mkdirSync(DATA_DIR, { recursive: true })
  db = new DatabaseSync(DB_FILE)
  // WAL : lectures et écritures en même temps, et plus solide en cas de coupure.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)
  db.exec(MEDIA_SCHEMA)
  db.exec(SHARES_SCHEMA)
  db.exec(COMMENTS_SCHEMA)
  // Colonnes ajoutées après la 1.0 : on les crée si la base est plus ancienne.
  const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name)
  if (!cols.includes('email')) db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''")
  if (!cols.includes('tour_done')) db.exec('ALTER TABLE users ADD COLUMN tour_done INTEGER NOT NULL DEFAULT 0')
  if (!cols.includes('seen_version')) db.exec("ALTER TABLE users ADD COLUMN seen_version TEXT NOT NULL DEFAULT ''")
}

export const getDb = () => db

// Remplacer la base par un autre fichier (restauration d'une sauvegarde).
export function replaceDbWith(copy: (target: string) => void) {
  db.close()
  for (const ext of ['-wal', '-shm']) if (existsSync(DB_FILE + ext)) rmSync(DB_FILE + ext)
  copy(DB_FILE)
  openDb()
}

// ---------- Petits outils ----------

export function getSetting(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value ?? fallback
}
export function setSetting(key: string, value: string) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
}

export const countUsers = () => (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n
export const userById = (id: number) => db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined
export const userByLogin = (login: string) => db.prepare('SELECT * FROM users WHERE login = ?').get(login) as User | undefined

// Ce qu'on peut montrer d'un compte (jamais le mot de passe chiffré).
export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  login: u.login,
  role: u.role,
  lang: u.lang,
  mustChange: u.must_change === 1,
  createdAt: u.created_at,
  lastSeen: u.last_seen,
  email: u.email ?? '',
  tourDone: u.tour_done === 1,
  seenVersion: u.seen_version ?? '',
})
