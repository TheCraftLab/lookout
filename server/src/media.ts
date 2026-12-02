// L'historique des versions des chapitres et les fichiers audio du fond
// sonore. Avant, ils restaient dans le navigateur ; maintenant ils sont
// dans la base, donc sur tous tes appareils et dans les sauvegardes.

import { getDb } from './db.js'

export const VERSIONS_KEPT = 30 // par chapitre
export const SOUND_MAX = Number(process.env.SOUND_MAX_MB ?? 30) * 1024 * 1024 // par fichier
export const SOUNDS_TOTAL_MAX = Number(process.env.SOUNDS_TOTAL_MB ?? 300) * 1024 * 1024 // par compte

export const MEDIA_SCHEMA = `
CREATE TABLE IF NOT EXISTS versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  words INTEGER NOT NULL,
  source TEXT NOT NULL,
  content TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS versions_by_chapter ON versions (user_id, chapter_id, created_at);
CREATE TABLE IF NOT EXISTS sounds (
  id TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  added_at INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (user_id, id)
);
`

export type VersionRow = { id: number; chapterId: string; createdAt: number; words: number; source: string; content: string }

export function listVersions(userId: number, chapterId: string): VersionRow[] {
  return getDb()
    .prepare(
      `SELECT id, chapter_id AS chapterId, created_at AS createdAt, words, source, content
       FROM versions WHERE user_id = ? AND chapter_id = ? ORDER BY created_at DESC, id DESC`,
    )
    .all(userId, chapterId) as VersionRow[]
}

// Ajoute une version, sauf si le texte n'a pas changé depuis la dernière.
// On ne garde que les 30 plus récentes de chaque chapitre.
export function addVersion(userId: number, v: { chapterId: string; content: string; words: number; source: string; createdAt?: number }): boolean {
  const last = getDb()
    .prepare('SELECT content FROM versions WHERE user_id = ? AND chapter_id = ? ORDER BY created_at DESC, id DESC LIMIT 1')
    .get(userId, v.chapterId) as { content: string } | undefined
  if (last?.content === v.content) return false
  getDb()
    .prepare('INSERT INTO versions (user_id, chapter_id, created_at, words, source, content) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId, v.chapterId, v.createdAt ?? Date.now(), v.words, v.source.slice(0, 40), v.content)
  getDb()
    .prepare(
      `DELETE FROM versions WHERE user_id = ? AND chapter_id = ? AND id NOT IN
       (SELECT id FROM versions WHERE user_id = ? AND chapter_id = ? ORDER BY created_at DESC, id DESC LIMIT ?)`,
    )
    .run(userId, v.chapterId, userId, v.chapterId, VERSIONS_KEPT)
  return true
}

export const allVersions = (userId: number) =>
  getDb()
    .prepare('SELECT chapter_id AS chapterId, created_at AS createdAt, words, source, content FROM versions WHERE user_id = ? ORDER BY created_at')
    .all(userId) as Omit<VersionRow, 'id'>[]

// ---------- Sons ----------

export type SoundMeta = { id: string; name: string; mime: string; size: number; addedAt: number }

export const listSounds = (userId: number) =>
  getDb()
    .prepare('SELECT id, name, mime, size, added_at AS addedAt FROM sounds WHERE user_id = ? ORDER BY added_at')
    .all(userId) as SoundMeta[]

export const getSound = (userId: number, id: string) =>
  getDb().prepare('SELECT mime, data FROM sounds WHERE user_id = ? AND id = ?').get(userId, id) as { mime: string; data: Uint8Array } | undefined

export const soundsTotal = (userId: number) =>
  (getDb().prepare('SELECT COALESCE(SUM(size), 0) AS n FROM sounds WHERE user_id = ?').get(userId) as { n: number }).n

export function addSound(userId: number, s: { id: string; name: string; mime: string; data: Buffer; addedAt?: number }) {
  getDb()
    .prepare('INSERT OR REPLACE INTO sounds (id, user_id, name, mime, size, added_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(s.id, userId, s.name.slice(0, 120), s.mime.slice(0, 60), s.data.length, s.addedAt ?? Date.now(), s.data)
}

export const removeSound = (userId: number, id: string) => getDb().prepare('DELETE FROM sounds WHERE user_id = ? AND id = ?').run(userId, id)

export const allSounds = (userId: number) =>
  (getDb().prepare('SELECT id, name, mime, added_at AS addedAt, data FROM sounds WHERE user_id = ?').all(userId) as (Omit<SoundMeta, 'size'> & { data: Uint8Array })[]).map(
    (s) => ({ ...s, data: Buffer.from(s.data).toString('base64') }),
  )
