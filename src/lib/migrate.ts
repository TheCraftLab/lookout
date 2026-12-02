// Mise à niveau des données.
// Une sauvegarde faite par une ancienne version de l'appli (ou reçue du Pi)
// n'a pas forcément tous les champs ajoutés depuis. Ici, on complète ce qui
// manque avec des valeurs par défaut, sans rien perdre.

import { DEFAULT_SETTINGS, type Chapter, type Library, type Project, type Universe } from '../types'
import { t } from './i18n'

const id = () => Math.random().toString(36).slice(2, 10)

export function newUniverse(name = t('Mon univers')): Universe {
  return { id: id(), name, entries: [], updatedAt: Date.now() }
}

function normalizeChapter(c: Partial<Chapter> & { id: string }): Chapter {
  return {
    id: c.id,
    title: c.title ?? 'Chapitre',
    content: c.content ?? '',
    updatedAt: c.updatedAt ?? Date.now(),
    summary: c.summary ?? '',
    status: c.status ?? 'brouillon',
    notes: (c.notes ?? []).map((n) => ({ ...n, pos: n.pos ?? 0 })),
  }
}

export function normalizeLibrary(raw: Library): Library {
  const universes: Universe[] = (raw.universes ?? []).map((u) => ({ ...u, entries: u.entries ?? [] }))
  // Une ancienne sauvegarde sans univers : on en crée un pour tous les projets.
  if (universes.length === 0) universes.push(newUniverse())
  const firstUniverse = universes[0].id

  const projects: Project[] = raw.projects.map((p) => ({
    ...p,
    chapters: p.chapters.map(normalizeChapter),
    universeId: universes.some((u) => u.id === p.universeId) ? p.universeId : firstUniverse,
    goal: p.goal ?? { words: 0, deadline: '' },
    history: p.history ?? {},
    archived: p.archived ?? false,
  }))

  return {
    ...raw,
    projects,
    universes,
    ideas: raw.ideas ?? [],
    deleted: raw.deleted ?? [],
    settings: { ...DEFAULT_SETTINGS, ...raw.settings },
  }
}
