// Envoyer et recevoir les textes du compte connecté.
// Chaque enregistrement sur le serveur a un numéro de « révision ».
// Si un autre appareil a écrit entre-temps, le serveur refuse (conflit)
// et renvoie sa version : on fusionne les deux.

import type { Chapter, Entry, Idea, Library, Project, Universe } from '../types'
import { ApiError, api } from './api'
import { normalizeLibrary } from './migrate'

export type ServerData = { revision: number; savedAt: string; library: Library | null }

export const pull = () => api<ServerData>('/api/library')

export async function push(library: Library, baseRevision: number): Promise<{ ok: true; revision: number } | { ok: false; server: ServerData }> {
  try {
    const r = await api<{ revision: number }>('/api/library', 'PUT', { baseRevision, library })
    return { ok: true, revision: r.revision }
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return { ok: false, server: e.data as unknown as ServerData }
    throw e
  }
}

// Fusion de deux bibliothèques (ici et sur le serveur).
// Règle simple : pour chaque chapitre, on garde la version modifiée
// le plus récemment. Les projets et chapitres qui n'existent que
// d'un côté sont gardés.
export function merge(localRaw: Library, remoteRaw: Library): Library {
  // Les deux côtés peuvent venir de versions différentes de l'appli.
  const local = normalizeLibrary(localRaw)
  // Un côté sans univers (ancienne sauvegarde) : on lui prête celui de l'autre
  // (sinon la mise à niveau créerait un second univers vide).
  const remote = normalizeLibrary(remoteRaw.universes?.length ? remoteRaw : { ...remoteRaw, universes: local.universes })

  // Petit outil générique : réunit deux listes d'objets qui ont un « id ».
  // Quand un objet existe des deux côtés, « pick » choisit lequel garder.
  function unite<T extends { id: string }>(a: T[], b: T[], pick: (x: T, y: T) => T): T[] {
    const out: T[] = []
    for (const x of a) {
      const y = b.find((o) => o.id === x.id)
      out.push(y ? pick(x, y) : x)
    }
    for (const y of b) if (!a.some((o) => o.id === y.id)) out.push(y)
    return out
  }
  const newest = <T extends { updatedAt: number }>(x: T, y: T) => (x.updatedAt >= y.updatedAt ? x : y)

  // Ce qui a été supprimé d'un côté ne revient pas par l'autre.
  const deleted = [...new Set([...local.deleted, ...remote.deleted])]
  const gone = new Set(deleted)
  const alive = <T extends { id: string }>(list: T[]) => list.filter((x) => !gone.has(x.id))

  // Un projet présent des deux côtés : ses réglages (nom, objectif, archivage,
  // énoncé, ordre des chapitres...) viennent du côté modifié le plus récemment ;
  // chaque chapitre, lui, reste départagé un par un.
  const projects = alive(
    unite<Project>(local.projects, remote.projects, (l, r) => {
      const localWins = (l.metaUpdatedAt ?? 0) >= (r.metaUpdatedAt ?? 0)
      const chapters = localWins
        ? unite<Chapter>(l.chapters, r.chapters, newest)
        : unite<Chapter>(r.chapters, l.chapters, (x, y) => newest(y, x)) // à égalité, le local gagne
      return { ...(localWins ? l : r), chapters, history: { ...r.history, ...l.history } }
    }),
  ).map((p) => ({ ...p, chapters: alive(p.chapters) }))
  const universes = unite<Universe>(local.universes, remote.universes, (l, r) => ({
    ...newest(l, r),
    entries: unite<Entry>(l.entries, r.entries, newest),
  })).map((u) => ({ ...u, entries: alive(u.entries) }))
  const ideas = alive(unite<Idea>(local.ideas, remote.ideas, (l) => l)).sort((a, b) => b.createdAt - a.createdAt)

  const stats =
    local.stats.day === remote.stats.day
      ? { day: local.stats.day, written: Math.max(local.stats.written, remote.stats.written) }
      : local.stats.day > remote.stats.day
        ? local.stats
        : remote.stats
  return { ...local, projects, universes, ideas, stats, deleted }
}
