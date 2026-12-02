// Copie de secours dans le navigateur (localStorage).
// Les textes vivent sur le serveur, mais on en garde une copie ici : si
// la connexion coupe, tu continues d'écrire, et tout repart au retour.
// Une copie par compte, pour que deux personnes sur le même ordinateur
// ne se mélangent pas.

import { DEFAULT_SETTINGS, type Library, type Project } from '../types'
import { getLang, t } from './i18n'
import { newUniverse, normalizeLibrary } from './migrate'
import { countWords } from './text'

let KEY = 'lookout:library'
let META_KEY = 'lookout:sync'
export function setStorageUser(userId: number) {
  KEY = `lookout:library:${userId}`
  META_KEY = `lookout:sync:${userId}`
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10)
}

export function today(): string {
  // Date du jour au format AAAA-MM-JJ, à l'heure locale
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function totalWords(projects: Project[]): number {
  return projects.reduce(
    (sum, p) => sum + p.chapters.reduce((s, c) => s + countWords(c.content), 0),
    0,
  )
}

// Ce qu'on affiche à la toute première ouverture, dans la langue du compte.
const STARTER_FR = `# Bienvenue dans Lookout

Écris, et tout le reste s'efface. Seule la phrase en cours reste nette.

Bouge la souris pour faire revenir les outils. **Échap** les cache ou les montre. **Ctrl+S** enregistre tout de suite, mais tout est déjà enregistré tout seul.

Le Markdown léger marche : un *mot en italique*, un **mot en gras**, et un # devant une ligne pour un titre.
`
const STARTER_EN = `# Welcome to Lookout

Write, and everything else fades away. Only the sentence you are writing stays sharp.

Move the mouse to bring the tools back. **Esc** hides or shows them. **Ctrl+S** saves right away, but everything is already saved on its own.

Light Markdown works: an *italic word*, a **bold word**, and a # at the start of a line for a heading.
`

function starterLibrary(): Library {
  const chapterId = newId()
  const projectId = newId()
  const content = getLang() === 'en' ? STARTER_EN : STARTER_FR
  const universe = newUniverse()
  const projects: Project[] = [
    {
      id: projectId,
      name: t('Mon premier projet'),
      chapters: [{ id: chapterId, title: t('Chapitre 1'), content, updatedAt: Date.now(), summary: '', status: 'brouillon', notes: [] }],
      universeId: universe.id,
      goal: { words: 0, deadline: '' },
      history: {},
      archived: false,
    },
  ]
  return {
    version: 1,
    projects,
    universes: [universe],
    ideas: [],
    currentProjectId: projectId,
    currentChapterId: chapterId,
    settings: { ...DEFAULT_SETTINGS },
    stats: { day: today(), written: 0 },
    deleted: [],
  }
}

// Met à niveau une bibliothèque (venue du serveur ou d'ici).
export function prepareLibrary(lib: Library): Library {
  // Les réglages absents d'une ancienne sauvegarde prennent leur valeur par défaut.
  const stats = typeof lib.stats?.written === 'number' ? lib.stats : { day: today(), written: 0 }
  const settings = { ...DEFAULT_SETTINGS, ...lib.settings }
  return normalizeLibrary({ ...lib, stats, settings })
}

// La copie gardée dans ce navigateur, ou null.
export function loadCachedLibrary(): Library | null {
  try {
    const raw = localStorage.getItem(KEY)
    const lib = raw ? (JSON.parse(raw) as Library) : null
    return lib && lib.version === 1 && lib.projects.length > 0 ? prepareLibrary(lib) : null
  } catch {
    return null
  }
}

export const newLibrary = () => starterLibrary()

// Ce que le serveur a reçu en dernier : sa révision et une empreinte du
// texte envoyé. Si la copie d'ici a une autre empreinte, c'est qu'elle a
// des modifications pas encore envoyées.
export type SyncMeta = { revision: number; hash: string }
export function loadSyncMeta(): SyncMeta | null {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? 'null')
  } catch {
    return null
  }
}
export function saveSyncMeta(meta: SyncMeta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    /* pas grave */
  }
}
export function forgetCache() {
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem(META_KEY)
  } catch {
    /* pas grave */
  }
}

// Une empreinte rapide d'un texte (pas de la sécurité, juste « a-t-il changé ? »).
export function quickHash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36) + ':' + s.length
}

// Renvoie true si la sauvegarde a marché.
export function saveLibrary(lib: Library): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib))
    return true
  } catch {
    return false
  }
}
