// Commentaires d'un relecteur dans la marge (#21).
//
// Quelqu'un qui a accès à un projet partagé (lecture ou écriture) laisse un
// commentaire sur un passage. L'auteur le voit dans sa marge, peut répondre
// et le marquer comme réglé. Les commentaires vivent dans leur propre table,
// à côté de la bibliothèque : en ajouter un ne touche jamais au texte.
// Comme une note, un commentaire s'accroche à son passage par le texte cité.

import type { Express, Response } from 'express'
import { getDb } from './db.js'
import { requireUser } from './auth.js'
import { findProject, modeOf } from './shares.js'

export const COMMENTS_SCHEMA = `
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  quote TEXT NOT NULL DEFAULT '',
  pos INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_project ON comments (owner_id, project_id);
`

const MAX_TEXT = 2000
const MAX_QUOTE = 500
const MAX_PER_PROJECT = 2000 // garde-fou contre un remplissage sans fin

type Row = {
  id: number; chapter_id: string; author_id: number | null; author_name: string | null; parent_id: number | null
  quote: string; pos: number; text: string; resolved: number; created_at: number
}

const toJson = (r: Row) => ({
  id: r.id,
  chapterId: r.chapter_id,
  authorId: r.author_id,
  authorName: r.author_name ?? '',
  parentId: r.parent_id,
  quote: r.quote,
  pos: r.pos,
  text: r.text,
  resolved: r.resolved === 1,
  createdAt: r.created_at,
})

export function registerComments(app: Express) {
  const bad = (res: Response, error: string, status = 400) => res.status(status).json({ error })
  const db = () => getDb()

  // L'auteur du projet, ou quelqu'un avec qui il est partagé.
  const access = (req: { params: Record<string, unknown>; user?: { id: number } }) => {
    const ownerId = Number(req.params.ownerId)
    const projectId = String(req.params.projectId)
    let mode = Number.isInteger(ownerId) ? modeOf(ownerId, projectId, req.user!.id) : null
    // Un projet supprimé n'est plus partagé : ses commentaires non plus.
    if (mode && !findProject(ownerId, projectId).project) mode = null
    return { ownerId, projectId, mode }
  }
  const one = (ownerId: number, projectId: string, id: number) =>
    db().prepare('SELECT * FROM comments WHERE id = ? AND owner_id = ? AND project_id = ?').get(id, ownerId, projectId) as
      | { id: number; author_id: number | null; parent_id: number | null; chapter_id: string }
      | undefined

  app.get('/api/comments/:ownerId/:projectId', requireUser, (req, res) => {
    const { ownerId, projectId, mode } = access(req)
    if (!mode) return bad(res, 'not_found', 404)
    const rows = db()
      .prepare(
        `SELECT c.*, u.name AS author_name FROM comments c LEFT JOIN users u ON u.id = c.author_id
         WHERE c.owner_id = ? AND c.project_id = ? ORDER BY c.created_at, c.id`,
      )
      .all(ownerId, projectId) as Row[]
    res.json({ comments: rows.map(toJson) })
  })

  app.post('/api/comments/:ownerId/:projectId', requireUser, (req, res) => {
    const { ownerId, projectId, mode } = access(req)
    if (!mode) return bad(res, 'not_found', 404)
    const b = req.body ?? {}
    const text = typeof b.text === 'string' ? b.text.trim() : ''
    if (!text || text.length > MAX_TEXT) return bad(res, 'bad_text')
    const count = (db().prepare('SELECT COUNT(*) AS n FROM comments WHERE owner_id = ? AND project_id = ?').get(ownerId, projectId) as { n: number }).n
    if (count >= MAX_PER_PROJECT) return bad(res, 'too_many', 409)
    let chapterId = typeof b.chapterId === 'string' ? b.chapterId.slice(0, 100) : ''
    let parentId: number | null = null
    let quote = ''
    let pos = 0
    if (b.parentId !== undefined && b.parentId !== null) {
      // Une réponse : elle suit le commentaire de départ (pas de réponse à une réponse).
      const parent = one(ownerId, projectId, Number(b.parentId))
      if (!parent || parent.parent_id !== null) return bad(res, 'not_found', 404)
      parentId = parent.id
      chapterId = parent.chapter_id
      // Une réponse rouvre la discussion.
      db().prepare('UPDATE comments SET resolved = 0 WHERE id = ?').run(parent.id)
    } else {
      quote = typeof b.quote === 'string' ? b.quote.slice(0, MAX_QUOTE) : ''
      pos = Number.isFinite(b.pos) ? Math.max(0, Math.floor(b.pos)) : 0
      if (!chapterId || !quote.trim()) return bad(res, 'bad_quote')
    }
    const r = db()
      .prepare('INSERT INTO comments (owner_id, project_id, chapter_id, author_id, parent_id, quote, pos, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(ownerId, projectId, chapterId, req.user!.id, parentId, quote, pos, text, Date.now())
    const row = db()
      .prepare('SELECT c.*, u.name AS author_name FROM comments c LEFT JOIN users u ON u.id = c.author_id WHERE c.id = ?')
      .get(Number(r.lastInsertRowid)) as Row
    res.json({ comment: toJson(row) })
  })

  // Réglé / pas réglé : l'auteur du projet, ou celui qui a écrit le commentaire.
  app.patch('/api/comments/:ownerId/:projectId/:id', requireUser, (req, res) => {
    const { ownerId, projectId, mode } = access(req)
    if (!mode) return bad(res, 'not_found', 404)
    const c = one(ownerId, projectId, Number(req.params.id))
    if (!c || c.parent_id !== null) return bad(res, 'not_found', 404)
    if (mode !== 'owner' && c.author_id !== req.user!.id) return bad(res, 'forbidden', 403)
    if (typeof req.body?.resolved !== 'boolean') return bad(res, 'bad_request')
    db().prepare('UPDATE comments SET resolved = ? WHERE id = ?').run(req.body.resolved ? 1 : 0, c.id)
    res.json({ ok: true })
  })

  // Supprimer : l'auteur du projet, ou celui qui l'a écrit. Les réponses partent avec.
  app.delete('/api/comments/:ownerId/:projectId/:id', requireUser, (req, res) => {
    const { ownerId, projectId, mode } = access(req)
    if (!mode) return bad(res, 'not_found', 404)
    const c = one(ownerId, projectId, Number(req.params.id))
    if (!c) return bad(res, 'not_found', 404)
    if (mode !== 'owner' && c.author_id !== req.user!.id) return bad(res, 'forbidden', 403)
    db().prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').run(c.id, c.id)
    res.json({ ok: true })
  })
}
