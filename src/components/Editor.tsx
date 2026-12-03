// Le cœur de l'appli : la zone d'écriture avec le focus.
//
// L'astuce : deux couches l'une sur l'autre, avec exactement la même police.
// 1. En dessous, un « miroir » : une copie du texte, mise en forme
//    (phrases pâles, Markdown léger). C'est ce que tu vois.
// 2. Au-dessus, un vrai <textarea> au texte transparent : c'est là que
//    tu tapes. On n'en voit que le curseur et la sélection.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FocusMode } from '../types'
import { activeSegment, markdownRanges, splitParagraphs, splitSentences, type StyleRange } from '../lib/text'
import { t } from '../lib/i18n'

type Props = {
  content: string
  focus: FocusMode
  typewriter: boolean
  onChange: (text: string) => void
  onTyping: () => void
  extraRanges?: StyleRange[] // noms reconnus, notes, relecture...
  noDim?: boolean // pas d'estompage (mode relecture)
  onCtrlClick?: (position: number) => void // Ctrl+clic sur le texte
  onSelectionChange?: (start: number, end: number) => void
  // Demande de sélection venue de l'extérieur (résultat de recherche).
  // « key » change à chaque demande, même pour la même position.
  selectRequest?: { start: number; end: number; key: number } | null
  sheetRef?: React.RefObject<HTMLDivElement | null>
  children?: ReactNode // éléments posés sur la feuille (notes en marge)
  header?: ReactNode // posé au-dessus du texte, dans la même colonne (l'énoncé d'un exercice)
  mentions?: Mention[] // les fiches qu'on peut insérer en tapant « @ »
  // Créer une fiche depuis « @ » quand le nom tapé n'existe pas encore
  creatable?: { type: string; label: string; color: string }[]
  onCreateEntry?: (type: string, name: string) => void
  readOnly?: boolean // chapitre partagé en lecture, ou verrouillé par quelqu'un d'autre
  // La souris survole le texte : position dans le texte sous le pointeur
  // (null quand elle sort), avec les coordonnées du pointeur à l'écran.
  onHover?: (pos: number | null, x: number, y: number) => void
}

// Une fiche proposée après « @ ». « create » : la ligne « + Créer … ».
export type Mention = { id: string; name: string; hint: string; color: string; search: string; create?: string }

export function Editor({ content, focus, typewriter, onChange, onTyping, extraRanges, noDim, onCtrlClick, onSelectionChange, selectRequest, sheetRef, children, header, mentions, creatable, onCreateEntry, readOnly, onHover }: Props) {
  const [caret, setCaret] = useState(content.length)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // ---- « @ » : insérer le nom d'une fiche ----
  // atPos = position du « @ » tapé, ou null quand la liste est fermée.
  const [atPos, setAtPos] = useState<number | null>(null)
  const [pick, setPick] = useState(0) // ligne choisie dans la liste
  const [pendingCaret, setPendingCaret] = useState<number | null>(null)
  const atQuery = atPos !== null ? content.slice(atPos + 1, caret) : ''
  const atOpen = atPos !== null && content[atPos] === '@' && caret > atPos && !/\n/.test(atQuery) && atQuery.length <= 30
  const found = atOpen ? (mentions ?? []).filter((m) => m.search.toLowerCase().includes(atQuery.toLowerCase())) : []
  // Le nom tapé n'est pas une fiche : on propose de la créer, un type par ligne.
  const typed = atQuery.trim()
  const exists = found.some((m) => m.name.toLowerCase() === typed.toLowerCase())
  const createLines: Mention[] =
    atOpen && typed && !exists && onCreateEntry
      ? (creatable ?? []).map((c) => ({ id: 'new:' + c.type, name: typed, hint: t('+ Créer : {type}', { type: c.label }), color: c.color, search: '', create: c.type }))
      : []
  const choices = [...found.slice(0, createLines.length ? 4 : 8), ...createLines]
  const insertMention = (m: Mention) => {
    if (atPos === null) return
    if (m.create) onCreateEntry?.(m.create, m.name)
    onChange(content.slice(0, atPos) + m.name + content.slice(caret))
    setPendingCaret(atPos + m.name.length)
    setAtPos(null)
  }
  // Après l'insertion, on replace le curseur juste après le nom.
  useEffect(() => {
    const el = inputRef.current
    if (pendingCaret === null || !el) return
    el.focus()
    el.setSelectionRange(pendingCaret, pendingCaret)
    setCaret(pendingCaret)
    setPendingCaret(null)
  }, [pendingCaret])

  // useMemo : on ne recalcule que si le texte ou le curseur change.
  const nodes = useMemo(
    () => renderMirror(content, caret, noDim ? 'aucun' : focus, caretRef, extraRanges ?? []),
    [content, caret, focus, noDim, extraRanges],
  )

  // Sélection demandée de l'extérieur : on place le curseur et on sélectionne.
  useEffect(() => {
    const el = inputRef.current
    if (!el || !selectRequest) return
    el.focus()
    el.setSelectionRange(selectRequest.start, selectRequest.end)
    setCaret(selectRequest.start)
  }, [selectRequest])

  // Après chaque affichage : on fait défiler pour garder le curseur visible
  // (ou au milieu de l'écran en mode machine à écrire).
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const mark = caretRef.current
    if (!scroller || !mark) return
    const sRect = scroller.getBoundingClientRect()
    const mRect = mark.getBoundingClientRect()
    const y = mRect.top - sRect.top // position du curseur dans la zone visible
    if (typewriter) {
      scroller.scrollTop += y - sRect.height / 2 + mRect.height / 2
    } else if (y < 40) {
      scroller.scrollTop += y - 40
    } else if (y > sRect.height - 80) {
      scroller.scrollTop += y - (sRect.height - 80)
    }
  }, [nodes, typewriter])

  // Survol : le textarea (au-dessus) reçoit la souris, mais c'est le miroir
  // (en dessous) qui sait où sont les mots. On rend le miroir « touchable »
  // le temps d'une mesure, on demande au navigateur quelle lettre est sous le
  // pointeur, puis on remet tout comme avant. Une mesure par image au plus.
  const hoverFrame = useRef(0)
  const hoverAt = (x: number, y: number) => {
    if (!onHover) return
    cancelAnimationFrame(hoverFrame.current)
    hoverFrame.current = requestAnimationFrame(() => onHover(positionAt(scrollerRef.current, inputRef.current, x, y), x, y))
  }

  const syncCaret = () => {
    const el = inputRef.current
    if (!el) return
    setCaret(el.selectionStart)
    onSelectionChange?.(el.selectionStart, el.selectionEnd)
  }

  return (
    <div className={`scroller${typewriter ? ' typewriter' : ''}`} ref={scrollerRef}>
      {header && <div className="sheetHead">{header}</div>}
      <div className="sheet" ref={sheetRef} data-tour="sheet">
        <div className="mirror" aria-hidden="true">
          {nodes}
        </div>
        <textarea
          ref={inputRef}
          className="input"
          value={content}
          readOnly={readOnly}
          spellCheck
          autoFocus
          aria-label={t('Texte du chapitre')}
          onChange={(e) => {
            const pos = e.target.selectionStart
            const v = e.target.value
            // Un « @ » tapé en début de mot ouvre la liste des fiches
            if ((mentions?.length || onCreateEntry) && v.length === content.length + 1 && v[pos - 1] === '@' && (pos === 1 || /\s|[(«"']/.test(v[pos - 2]))) {
              setAtPos(pos - 1)
              setPick(0)
            }
            onChange(v)
            setCaret(pos)
          }}
          onSelect={syncCaret}
          onKeyUp={syncCaret}
          onMouseMove={onHover ? (e) => hoverAt(e.clientX, e.clientY) : undefined}
          onMouseLeave={
            onHover
              ? (e) => {
                  cancelAnimationFrame(hoverFrame.current)
                  onHover(null, e.clientX, e.clientY)
                }
              : undefined
          }
          onClick={(e) => {
            syncCaret()
            if ((e.ctrlKey || e.metaKey) && onCtrlClick) onCtrlClick(e.currentTarget.selectionStart)
          }}
          onKeyDown={(e) => {
            if (atOpen) {
              // La liste des fiches est ouverte : les flèches, Entrée et Échap la pilotent.
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const n = Math.max(1, choices.length)
                setPick((p) => (p + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
                return
              }
              if ((e.key === 'Enter' || e.key === 'Tab') && choices.length > 0) {
                e.preventDefault()
                insertMention(choices[Math.min(pick, choices.length - 1)])
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault() // ne bascule pas le mode zen
                setAtPos(null)
                return
              }
            }
            // Une vraie touche de frappe (pas Ctrl, pas les flèches) : mode zen.
            if (!e.ctrlKey && !e.metaKey && (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace')) onTyping()
          }}
        />
        {children}
        {atOpen && (
          <MentionList caretRef={caretRef} choices={choices} pick={Math.min(pick, choices.length - 1)} onPick={insertMention} />
        )}
      </div>
    </div>
  )
}

// La petite liste qui s'ouvre sous le curseur après « @ ».
function MentionList({ caretRef, choices, pick, onPick }: { caretRef: React.RefObject<HTMLSpanElement | null>; choices: Mention[]; pick: number; onPick: (m: Mention) => void }) {
  const mark = caretRef.current
  const top = mark ? mark.offsetTop + 34 : 0
  const left = mark ? Math.min(mark.offsetLeft, 420) : 0
  return (
    <div className="mentions" style={{ top, left }} role="listbox" aria-label={t('Insérer une fiche')}>
      {choices.length === 0 && <p className="small">{t('Tape un nom pour chercher une fiche, ou pour la créer. Échap pour fermer.')}</p>}
      {choices.map((m, i) => (
        <button
          key={m.id}
          role="option"
          aria-selected={i === pick}
          className={(i === pick ? 'on' : '') + (m.create ? ' create' : '')}
          // onMouseDown + preventDefault : le texte garde le curseur
          onMouseDown={(e) => {
            e.preventDefault()
            onPick(m)
          }}
        >
          <i style={{ background: m.color }} />
          <b>{m.name}</b>
          <small>{m.hint}</small>
        </button>
      ))}
    </div>
  )
}

// Construit le texte mis en forme du miroir.
// La position dans le texte sous le point (x, y) de l'écran, ou null.
// Chaque morceau du miroir porte sa position de départ (data-a).
function positionAt(scroller: HTMLElement | null, input: HTMLTextAreaElement | null, x: number, y: number): number | null {
  const mirror = scroller?.querySelector<HTMLElement>('.mirror')
  if (!mirror || !input) return null
  mirror.style.pointerEvents = 'auto'
  input.style.pointerEvents = 'none'
  let node: Node | null = null
  let offset = 0
  try {
    const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null }
    if (d.caretPositionFromPoint) {
      const p = d.caretPositionFromPoint(x, y)
      node = p?.offsetNode ?? null
      offset = p?.offset ?? 0
    } else {
      const r = document.caretRangeFromPoint?.(x, y)
      node = r?.startContainer ?? null
      offset = r?.startOffset ?? 0
    }
  } finally {
    mirror.style.pointerEvents = ''
    input.style.pointerEvents = ''
  }
  const span = node?.parentElement?.closest<HTMLElement>('[data-a]')
  if (!span || node?.nodeType !== Node.TEXT_NODE || !mirror.contains(span)) return null
  return Number(span.dataset.a) + offset
}

function renderMirror(
  text: string,
  caret: number,
  focus: FocusMode,
  caretRef: React.RefObject<HTMLSpanElement | null>,
  extra: StyleRange[],
): ReactNode[] {
  // 1. Le morceau actif (phrase ou paragraphe) qui reste net
  const segments = focus === 'paragraphe' ? splitParagraphs(text) : splitSentences(text)
  const active = focus === 'aucun' ? { start: 0, end: text.length } : activeSegment(segments, caret) ?? { start: 0, end: 0 }

  // 2. Les plages de Markdown
  const ranges = [...markdownRanges(text), ...extra]

  // 3. On coupe le texte à chaque endroit où le style change
  const cuts = new Set<number>([0, text.length, active.start, active.end, caret])
  for (const r of ranges) {
    cuts.add(r.start)
    cuts.add(r.end)
  }
  const points = [...cuts].filter((n) => n >= 0 && n <= text.length).sort((a, b) => a - b)

  const out: ReactNode[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (a === caret) out.push(<span key="caret" ref={caretRef} className="caret-mark" />)
    const classes = ranges.filter((r) => r.start <= a && r.end >= b).map((r) => r.cls)
    const inFocus = a >= active.start && b <= active.end
    if (!inFocus) classes.push('dim')
    // Un « data-r » permet de retrouver la position d'un passage (notes en marge)
    const tagged = ranges.find((r) => r.tag && r.start === a)
    out.push(
      <span key={a} className={classes.join(' ')} data-r={tagged?.tag} data-a={a}>
        {text.slice(a, b)}
      </span>,
    )
  }
  if (caret >= text.length) out.push(<span key="caret" ref={caretRef} className="caret-mark" />)
  // Un dernier caractère pour que le miroir ait la même hauteur que le textarea
  out.push(<span key="end">{'\n​'}</span>)
  return out
}
