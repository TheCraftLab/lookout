// Notes en marge.
// - MarginNotes : les notes posées à droite du texte, à la hauteur de leur
//   passage (quand l'écran est assez large).
// - NotesPanel : la liste des notes du chapitre, pour les écrire et les modifier.

import { useLayoutEffect, useRef, useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { NOTE_KINDS, locateNote, noteLabel } from '../lib/notes'
import type { MarginNote, NoteKind } from '../types'
import { t } from '../lib/i18n'

export type PlacedNote = { note: MarginNote; range: { start: number; end: number } | null }

// Les notes du chapitre, avec la position de leur passage dans le texte.
export function placeNotes(text: string, notes: MarginNote[]): PlacedNote[] {
  return notes.map((note) => ({ note, range: locateNote(text, note) }))
}

// ---------- Dans la marge ----------

type MarginProps = {
  placed: PlacedNote[]
  sheetRef: React.RefObject<HTMLDivElement | null>
  content: string
  activeId: string | null
  onPick: (id: string) => void
}

export function MarginNotes({ placed, sheetRef, content, activeId, onPick }: MarginProps) {
  const [tops, setTops] = useState<Record<string, number>>({})
  const boxRef = useRef<HTMLDivElement>(null)

  // Après chaque affichage, on mesure où se trouve chaque passage surligné
  // (grâce à son attribut data-r) et on place la note à la même hauteur.
  // Si deux notes se chevauchent, la seconde descend un peu.
  useLayoutEffect(() => {
    const measure = () => {
      const sheet = sheetRef.current
      const box = boxRef.current
      if (!sheet || !box) return
      const next: Record<string, number> = {}
      let bottom = 0
      for (const { note, range } of placed) {
        if (!range) continue
        const span = sheet.querySelector<HTMLElement>(`[data-r="n-${note.id}"]`)
        if (!span) continue
        const top = Math.max(span.offsetTop - 4, bottom)
        next[note.id] = top
        const card = box.querySelector<HTMLElement>(`[data-note="${note.id}"]`)
        bottom = top + (card?.offsetHeight ?? 60) + 8
      }
      setTops((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    measure()
    // On remesure si la largeur change (fenêtre redimensionnée, panneau ouvert)
    const ro = new ResizeObserver(measure)
    if (sheetRef.current) ro.observe(sheetRef.current)
    return () => ro.disconnect()
  }, [placed, content, sheetRef])

  return (
    <div className="marginNotes" ref={boxRef} aria-label={t('Notes en marge')}>
      {placed.map(({ note, range }) =>
        range ? (
          <button
            key={note.id}
            data-note={note.id}
            className={`mNote k-${note.kind}${activeId === note.id ? ' on' : ''}`}
            style={{ top: tops[note.id] ?? 0, visibility: tops[note.id] === undefined ? 'hidden' : 'visible' }}
            onClick={() => onPick(note.id)}
          >
            <b>{note.by ?? noteLabel(note.kind)}</b>
            <span>{note.text || t('Clique pour écrire la note')}</span>
          </button>
        ) : null,
      )}
    </div>
  )
}

// ---------- Le panneau ----------

type PanelProps = {
  api: LibraryApi
  placed: PlacedNote[]
  activeId: string | null
  canCreate: boolean
  onCreate: () => void
  onPick: (id: string) => void
  onClose: () => void
}

export function NotesPanel({ api, placed, activeId, canCreate, onCreate, onPick, onClose }: PanelProps) {
  const stop = (e: React.KeyboardEvent) => e.stopPropagation()
  const found = placed.filter((p) => p.range).sort((a, b) => a.range!.start - b.range!.start)
  const lost = placed.filter((p) => !p.range)

  const card = ({ note }: PlacedNote, orphan = false) => (
    <div key={note.id} className={`noteCard k-${note.kind}${activeId === note.id ? ' on' : ''}`}>
      <button className="quote" onClick={() => onPick(note.id)} title={orphan ? undefined : t('Voir le passage')}>
        {t('« {quote} »', { quote: note.quote.length > 90 ? note.quote.slice(0, 90) + '…' : note.quote })}
      </button>
      <textarea
        rows={2}
        value={note.text}
        placeholder={t('Ta note')}
        autoFocus={activeId === note.id && !note.text}
        onChange={(e) => api.updateNote(note.id, { text: e.target.value })}
        onKeyDown={stop}
      />
      <div className="noteBottom">
        <select value={note.kind} onChange={(e) => api.updateNote(note.id, { kind: e.target.value as NoteKind })} aria-label={t('Type de note')}>
          {NOTE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{t(k.label)}</option>)}
        </select>
        <button className="x" aria-label={t('Supprimer la note')} onClick={() => api.deleteNote(note.id)}>×</button>
      </div>
    </div>
  )

  return (
    <aside className="drawer notes" aria-label={t('Notes en marge')}>
      <div className="drawerHead">
        <b>{t('Notes du chapitre')}</b>
        <button className="x" onClick={onClose} aria-label={t('Fermer le panneau')}>×</button>
      </div>
      <button className="chip primary" disabled={!canCreate} onClick={onCreate}>{t('+ Note sur la sélection')}</button>
      <p className="small">{t('Sélectionne un passage puis clique ici, ou fais Ctrl+M.')}</p>
      {placed.length === 0 && <p className="small">{t('Aucune note dans ce chapitre.')}</p>}
      {found.map((p) => card(p))}
      {lost.length > 0 && (
        <>
          <div className="sec">{t('Passage introuvable (le texte a changé)')}</div>
          {lost.map((p) => card(p, true))}
        </>
      )}
    </aside>
  )
}
