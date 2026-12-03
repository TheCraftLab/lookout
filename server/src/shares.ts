// Partager un projet avec un autre compte du même serveur.
//
// Le projet reste dans la bibliothèque de son auteur. L'autre compte le voit
// dans « Partagés avec moi » :
// - en lecture seule : il lit, rien de plus ;
// - en lecture et écriture : il peut écrire dans les chapitres.
// Pour éviter que deux personnes écrivent en même temps dans le même
// chapitre, celui qui y écrit le « verrouille » (verrou renouvelé tant qu'il
// tape, rendu après une minute sans frappe, et oublié par le serveur au bout
// de 90 s sans nouvelles). L'autre voit le chapitre en lecture seule.

import type { Express, Response } from 'express'
import { getDb, userById } from './db.js'
import { requireUser } from './auth.js'
import { readLibrary, writeLibrary } from './library.js'

export const SHARES_SCHEMA = `
CREATE TABLE IF NOT EXISTS shares (
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, project_id, target_id)
);
CREATE TABLE IF NOT EXISTS chapter_locks (
  owner_id INTEGER NOT NULL,
  project_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, project_id, chapter_id)
);
`

const LOCK_MS = 90_000
export type Mode = 'read' | 'write'

type Chapter = { id: string; title: string; content: string; updatedAt: number; status?: string; summary?: string }
type Project = { id: string; name: string; chapters: Chapter[]; universeId: string; archived?: boolean }
type Lib = { projects: Project[]; universes: { id: string; name: string; entries: { id: string; name: string; type: string; aliases: string[] }[] }[] }

export const modeOf = (ownerId: number, projectId: string, userId: number): Mode | 'owner' | null => {
  if (ownerId === userId) return 'owner'
  const row = getDb().prepare('SELECT mode FROM shares WHERE owner_id = ? AND project_id = ? AND target_id = ?').get(ownerId, projectId, userId) as
    | { mode: Mode }
    | undefined
  return row?.mode ?? null
}

export const findProject = (ownerId: number, projectId: string) => {
  const stored = readLibrary(ownerId)
  const lib = stored.library as unknown as Lib | null
  const project = lib?.projects.find((p) => p.id === projectId)
  return { stored, lib, project }
}

// Qui tient le verrou d'un chapitre (en dehors de moi) ?
function lockHolder(ownerId: number, projectId: string, chapterId: string, me: number) {
  const row = getDb()
    .prepare('SELECT user_id, expires_at FROM chapter_locks WHERE owner_id = ? AND project_id = ? AND chapter_id = ?')
    .get(ownerId, projectId, chapterId) as { user_id: number; expires_at: number } | undefined
  if (!row || row.expires_at < Date.now() || row.user_id === me) return null
  return userById(row.user_id) ?? null
}

// Les chapitres d'un auteur qu'un collaborateur tient en ce moment.
export function lockedChapters(ownerId: number): { projectId: string; chapterId: string }[] {
  return getDb()
    .prepare('SELECT project_id AS projectId, chapter_id AS chapterId FROM chapter_locks WHERE owner_id = ? AND user_id != ? AND expires_at >= ?')
    .all(ownerId, ownerId, Date.now()) as { projectId: string; chapterId: string }[]
}

// Prend (ou renouvelle) le verrou d'un chapitre pour « me ».
function takeLock(ownerId: number, projectId: string, chapterId: string, me: number) {
  getDb()
    .prepare(
      `INSERT INTO chapter_locks (owner_id, project_id, chapter_id, user_id, expires_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(owner_id, project_id, chapter_id) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at`,
    )
    .run(ownerId, projectId, chapterId, me, Date.now() + LOCK_MS)
}

export function registerShares(app: Express) {
  const bad = (res: Response, error: string, status = 400) => res.status(status).json({ error })

  // Les autres comptes du serveur, pour choisir avec qui partager.
  app.get('/api/users/directory', requireUser, (req, res) => {
    const rows = getDb().prepare('SELECT id, name, login FROM users WHERE id != ? ORDER BY name').all(req.user!.id)
    res.json({ users: rows })
  })

  // ---------- Côté auteur : mes partages ----------

  app.get('/api/shares', requireUser, (req, res) => {
    const rows = getDb()
      .prepare(
        `SELECT s.project_id AS projectId, s.target_id AS targetId, s.mode, u.name, u.login
         FROM shares s JOIN users u ON u.id = s.target_id WHERE s.owner_id = ? ORDER BY u.name`,
      )
      .all(req.user!.id)
    res.json({ shares: rows })
  })

  app.post('/api/shares', requireUser, (req, res) => {
    const me = req.user!
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId : ''
    const target = Number(req.body?.targetId)
    const mode: Mode = req.body?.mode === 'write' ? 'write' : 'read'
    if (!findProject(me.id, projectId).project) return bad(res, 'not_found', 404)
    if (!userById(target) || target === me.id) return bad(res, 'bad_target')
    getDb()
      .prepare(
        `INSERT INTO shares (owner_id, project_id, target_id, mode, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(owner_id, project_id, target_id) DO UPDATE SET mode = excluded.mode`,
      )
      .run(me.id, projectId, target, mode, new Date().toISOString())
    res.json({ ok: true })
  })

  app.delete('/api/shares/:projectId/:targetId', requireUser, (req, res) => {
    getDb()
      .prepare('DELETE FROM shares WHERE owner_id = ? AND project_id = ? AND target_id = ?')
      .run(req.user!.id, req.params.projectId as string, Number(req.params.targetId))
    res.json({ ok: true })
  })

  // ---------- Côté lecteur : ce qu'on partage avec moi ----------

  app.get('/api/shared', requireUser, (req, res) => {
    const rows = getDb()
      .prepare(
        `SELECT s.owner_id AS ownerId, s.project_id AS projectId, s.mode, u.name AS ownerName
         FROM shares s JOIN users u ON u.id = s.owner_id WHERE s.target_id = ?`,
      )
      .all(req.user!.id) as { ownerId: number; projectId: string; mode: Mode; ownerName: string }[]
    const list = rows
      .map((r) => {
        const p = findProject(r.ownerId, r.projectId).project
        return p && !p.archived ? { ...r, name: p.name, chapters: p.chapters.length } : null
      })
      .filter(Boolean)
    res.json({ shared: list })
  })

  // Un projet partagé, avec les noms de son univers (pour les reconnaître dans le texte).
  app.get('/api/shared/:ownerId/:projectId', requireUser, (req, res) => {
    const ownerId = Number(req.params.ownerId)
    const projectId = req.params.projectId as string
    const mode = modeOf(ownerId, projectId, req.user!.id)
    if (!mode) return bad(res, 'not_found', 404)
    const { lib, project } = findProject(ownerId, projectId)
    if (!project || !lib) return bad(res, 'not_found', 404)
    const universe = lib.universes.find((u) => u.id === project.universeId)
    res.json({
      mode,
      ownerName: userById(ownerId)?.name ?? '',
      project: { id: project.id, name: project.name, chapters: project.chapters.map(({ id, title, content, updatedAt }) => ({ id, title, content, updatedAt })) },
      entries: (universe?.entries ?? []).map(({ id, name, type, aliases }) => ({ id, name, type, aliases })),
    })
  })

  // Écrire dans un chapitre partagé (il faut tenir son verrou).
  app.put('/api/shared/:ownerId/:projectId/chapters/:chapterId', requireUser, (req, res) => {
    const me = req.user!
    const ownerId = Number(req.params.ownerId)
    const projectId = req.params.projectId as string
    const chapterId = req.params.chapterId as string
    if (modeOf(ownerId, projectId, me.id) !== 'write') return bad(res, 'read_only', 403)
    const holder = lockHolder(ownerId, projectId, chapterId, me.id)
    if (holder) return res.status(423).json({ error: 'locked', holder: holder.name })
    if (typeof req.body?.content !== 'string') return bad(res, 'bad_request')
    const { stored, lib, project } = findProject(ownerId, projectId)
    const chapter = project?.chapters.find((c) => c.id === chapterId)
    if (!lib || !chapter) return bad(res, 'not_found', 404)
    // Personne d'autre ne tient le chapitre : on s'assure que c'est bien
    // nous qui le tenons (verrou pris ou renouvelé), pour que l'auteur le
    // voie verrouillé tant qu'on écrit.
    takeLock(ownerId, projectId, chapterId, me.id)
    chapter.content = req.body.content
    // Daté juste après la version remplacée, même si l'horloge de l'appareil
    // de l'auteur avance : à la fusion, c'est bien ce texte qui gagne.
    chapter.updatedAt = Math.max(Date.now(), (chapter.updatedAt || 0) + 1)
    const saved = writeLibrary(ownerId, stored.revision + 1, lib)
    res.json({ ok: true, updatedAt: chapter.updatedAt, revision: saved.revision })
  })

  // ---------- Verrous des chapitres ----------
  // Pris (ou renouvelé) en ouvrant un chapitre d'un projet partagé.

  app.post('/api/locks', requireUser, (req, res) => {
    const me = req.user!
    const { ownerId: o, projectId, chapterId } = req.body ?? {}
    const ownerId = Number(o) || me.id
    if (typeof projectId !== 'string' || typeof chapterId !== 'string') return bad(res, 'bad_request')
    const mode = modeOf(ownerId, projectId, me.id)
    if (mode !== 'owner' && mode !== 'write') return bad(res, 'read_only', 403)
    const holder = lockHolder(ownerId, projectId, chapterId, me.id)
    if (holder) return res.json({ ok: false, holder: holder.name })
    // « peek » : on regarde seulement si le chapitre est libre, sans le prendre.
    if (req.body?.peek === true) return res.json({ ok: true })
    takeLock(ownerId, projectId, chapterId, me.id)
    res.json({ ok: true })
  })

  app.post('/api/locks/release', requireUser, (req, res) => {
    const me = req.user!
    const { ownerId: o, projectId, chapterId } = req.body ?? {}
    getDb()
      .prepare('DELETE FROM chapter_locks WHERE owner_id = ? AND project_id = ? AND chapter_id = ? AND user_id = ?')
      .run(Number(o) || me.id, String(projectId), String(chapterId), me.id)
    res.json({ ok: true })
  })
}
