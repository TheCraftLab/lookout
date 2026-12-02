// Renommer une fiche partout dans le texte.
// Quand « Elias Rourke » devient « Elian Rourke », on remplace le nom complet,
// et, pour un personnage, le prénom seul (« Elias » → « Elian »).
// On garde la forme écrite : « ELIAS » devient « ELIAN », un surnom en
// minuscule écrit en début de phrase garde sa majuscule.

import type { EntryType } from '../types'

export type RenamePair = { from: string; to: string }

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean)

// Les remplacements à faire pour passer de l'ancien nom au nouveau.
export function renamePairs(oldName: string, newName: string, type: EntryType): RenamePair[] {
  const from = oldName.trim()
  const to = newName.trim()
  if (from.length < 2 || !to || from === to) return []
  const pairs: RenamePair[] = [{ from, to }]
  // Le prénom seul, pour un personnage au nom en plusieurs mots
  if (type === 'personnage') {
    const a = words(from)
    const b = words(to)
    if (a.length > 1 && b.length > 1 && a[0].length >= 2 && a[0] !== b[0]) pairs.push({ from: a[0], to: b[0] })
  }
  return pairs
}

// Une seule expression qui trouve toutes les formes de tous les anciens noms,
// en mots entiers. Les plus longs d'abord : « Elias Rourke » avant « Elias ».
function build(pairs: RenamePair[]) {
  const forms = new Map<string, string>() // forme trouvée → remplacement
  for (const { from, to } of [...pairs].sort((x, y) => y.from.length - x.from.length)) {
    const variants: [string, string][] = [
      [from, to],
      [capital(from), capital(to)],
      [from.toUpperCase(), to.toUpperCase()],
    ]
    for (const [f, r] of variants) if (!forms.has(f)) forms.set(f, r)
  }
  const keys = [...forms.keys()].sort((a, b) => b.length - a.length)
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${keys.map(escapeRegex).join('|')})(?![\\p{L}\\p{N}])`, 'gu')
  return { re, forms }
}

export function countRename(text: string, pairs: RenamePair[]): number {
  if (!pairs.length) return 0
  return [...text.matchAll(build(pairs).re)].length
}

export function applyRename(text: string, pairs: RenamePair[]): string {
  if (!pairs.length) return text
  const { re, forms } = build(pairs)
  return text.replace(re, (m) => forms.get(m) ?? m)
}
