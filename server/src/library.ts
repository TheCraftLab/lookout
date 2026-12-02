// Les textes de chaque compte : une « bibliothèque » (projets, chapitres,
// univers, idées), rangée en JSON dans la table libraries, avec un numéro
// de révision qui augmente à chaque enregistrement.

import { getDb } from './db.js'

export type Stored = { revision: number; savedAt: string; library: Record<string, unknown> | null }

export function readLibrary(userId: number): Stored {
  const row = getDb().prepare('SELECT revision, saved_at, data FROM libraries WHERE user_id = ?').get(userId) as
    | { revision: number; saved_at: string; data: string }
    | undefined
  if (!row) return { revision: 0, savedAt: '', library: null }
  return { revision: row.revision, savedAt: row.saved_at, library: JSON.parse(row.data) }
}

export function writeLibrary(userId: number, revision: number, library: unknown): Stored {
  const savedAt = new Date().toISOString()
  getDb()
    .prepare(
      `INSERT INTO libraries (user_id, revision, saved_at, data) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET revision = excluded.revision, saved_at = excluded.saved_at, data = excluded.data`,
    )
    .run(userId, revision, savedAt, JSON.stringify(library))
  return { revision, savedAt, library: library as Record<string, unknown> }
}

// Le nombre de mots d'un compte (pour la page Administration).
export function countLibraryWords(userId: number): number {
  const lib = readLibrary(userId).library as { projects?: { chapters?: { content?: string }[] }[] } | null
  let n = 0
  for (const p of lib?.projects ?? []) for (const c of p.chapters ?? []) n += (c.content ?? '').split(/\s+/).filter(Boolean).length
  return n
}

// ---------- Export et import d'un compte ----------

export const EXPORT_FORMAT = 'lookout-account'

// Accepte un export de Lookout, une sauvegarde de l'ancien serveur
// (« { revision, library } ») ou une bibliothèque seule.
export function extractLibrary(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const lib = (d.format === EXPORT_FORMAT || 'revision' in d ? d.library : d) as Record<string, unknown> | undefined
  return lib && Array.isArray(lib.projects) ? lib : null
}

type WithId = { id: string }
const list = (x: unknown) => (Array.isArray(x) ? (x as WithId[]) : [])

// Ajoute les projets, univers et idées d'un import à la bibliothèque,
// sans rien effacer. Ce qui existe déjà (même identifiant) est gardé tel quel.
export function mergeImport(current: Record<string, unknown> | null, incoming: Record<string, unknown>) {
  if (!current) return { library: incoming, added: list(incoming.projects).length }
  const add = (key: string) => {
    const mine = list(current[key])
    const extra = list(incoming[key]).filter((x) => !mine.some((m) => m.id === x.id))
    return { merged: [...mine, ...extra], added: extra.length }
  }
  const projects = add('projects')
  const universes = add('universes')
  const ideas = add('ideas')
  return { library: { ...current, projects: projects.merged, universes: universes.merged, ideas: ideas.merged }, added: projects.added }
}
