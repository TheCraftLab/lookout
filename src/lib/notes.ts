// Notes en marge.
// Une note est accrochée à un passage par son texte (« quote »), pas par
// sa position : si tu ajoutes des phrases avant, la note suit son passage.
// Si le passage apparaît plusieurs fois, on prend celui le plus proche de
// l'endroit où la note a été créée.

import type { MarginNote, NoteKind } from '../types'
import { t } from './i18n'

export const NOTE_KINDS: { kind: NoteKind; label: string }[] = [
  { kind: 'verifier', label: 'À vérifier' },
  { kind: 'incoherence', label: 'Incohérence' },
  { kind: 'idee', label: 'Idée' },
  { kind: 'note', label: 'Note' },
]
export const noteLabel = (k: NoteKind) => t(NOTE_KINDS.find((x) => x.kind === k)?.label ?? 'Note')

export function locateNote(text: string, note: MarginNote): { start: number; end: number } | null {
  if (!note.quote) return null
  let best = -1
  let bestDistance = Infinity
  for (let i = text.indexOf(note.quote); i >= 0; i = text.indexOf(note.quote, i + 1)) {
    const d = Math.abs(i - note.pos)
    if (d < bestDistance) {
      best = i
      bestDistance = d
    }
  }
  return best < 0 ? null : { start: best, end: best + note.quote.length }
}
