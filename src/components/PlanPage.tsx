// La vue Plan : les chapitres du projet en fiches, avec leur résumé
// et leur statut, qu'on réordonne en les glissant. En haut, l'objectif
// du projet (mots et date) avec sa courbe.

import { useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { countWords } from '../lib/text'
import type { ChapterStatus, Project } from '../types'
import { locale, t } from '../lib/i18n'

export const STATUSES: { id: ChapterStatus; label: string }[] = [
  { id: 'idee', label: 'Idée' },
  { id: 'brouillon', label: 'Brouillon' },
  { id: 'relire', label: 'À relire' },
  { id: 'fini', label: 'Fini' },
]

type Props = { api: LibraryApi; onOpen: (chapterId: string) => void }

export function PlanPage({ api, onOpen }: Props) {
  const { project } = api
  const [dragId, setDragId] = useState<string | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const stop = (e: React.KeyboardEvent) => e.stopPropagation()

  const drop = (index: number) => {
    if (dragId) api.reorderChapter(dragId, index)
    setDragId(null)
    setOverIndex(null)
  }

  return (
    <div className="page">
      <div className="pageHead">
        <h2>{t('Plan de « {name} »', { name: project.name })}</h2>
        <p className="small">{t('Glisse les fiches pour réordonner les chapitres. Clique un titre pour l\'ouvrir.')}</p>
      </div>
      <GoalBox api={api} />

      <div className="planGrid">
        {project.chapters.map((c, i) => (
          <div
            key={c.id}
            className={`planCard st-${c.status}${dragId === c.id ? ' dragging' : ''}${overIndex === i && dragId !== c.id ? ' over' : ''}`}
            draggable
            onDragStart={(e) => {
              setDragId(c.id)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', c.id) // nécessaire pour Firefox
            }}
            onDragOver={(e) => {
              e.preventDefault() // autorise le dépôt ici
              setOverIndex(i)
            }}
            onDrop={(e) => {
              e.preventDefault()
              drop(i)
            }}
            onDragEnd={() => { setDragId(null); setOverIndex(null) }}
          >
            <div className="planTop">
              <span className="num">{i + 1}</span>
              <button className="link planTitle" onClick={() => onOpen(c.id)}>{c.title}</button>
            </div>
            <textarea
              className="planSummary"
              rows={3}
              placeholder={t('Résumé en une ou deux phrases')}
              value={c.summary}
              onChange={(e) => api.updateChapterMeta(c.id, { summary: e.target.value })}
              onKeyDown={stop}
            />
            <div className="planBottom">
              <select value={c.status} onChange={(e) => api.updateChapterMeta(c.id, { status: e.target.value as ChapterStatus })} aria-label={t('Statut')}>
                {STATUSES.map((s) => <option key={s.id} value={s.id}>{t(s.label)}</option>)}
              </select>
              <span className="small">{countWords(c.content).toLocaleString(locale())} {t('mots')}</span>
            </div>
          </div>
        ))}
        <button className="planCard planAdd" onClick={api.addChapter}>{t('+ Nouveau chapitre')}</button>
      </div>
    </div>
  )
}

// ---------- L'objectif du projet ----------

const DAY = 24 * 60 * 60 * 1000

function GoalBox({ api }: { api: LibraryApi }) {
  const { project } = api
  const { goal } = project
  const words = project.chapters.reduce((s, c) => s + countWords(c.content), 0)
  const pct = goal.words > 0 ? Math.min(100, (words / goal.words) * 100) : 0

  // Rythme conseillé : les mots restants divisés par les semaines restantes.
  let pace = ''
  if (goal.words > 0 && goal.deadline) {
    const left = goal.words - words
    const days = Math.ceil((new Date(goal.deadline + 'T23:59:59').getTime() - Date.now()) / DAY)
    if (left <= 0) pace = t('Objectif atteint. Bravo !')
    else if (days <= 0) pace = t('Date dépassée. Il reste {left} mots : choisis une nouvelle date.', { left: left.toLocaleString(locale()) })
    else {
      const perWeek = Math.ceil(left / Math.max(1, days / 7))
      pace = t('Rythme conseillé : {perWeek} mots par semaine ({n} par jour) pendant {days} jour{s}.', { perWeek: perWeek.toLocaleString(locale()), n: Math.ceil(left / days).toLocaleString(locale()), days, s: days > 1 ? 's' : '' })
    }
  }

  return (
    <div className="goalBox">
      <div className="goalInputs">
        <label className="lbl">
          {t('Objectif (mots)')}
          <input
            type="number"
            min={0}
            step={1000}
            value={goal.words || ''}
            placeholder="60000"
            onChange={(e) => api.setProjectGoal({ ...goal, words: Math.max(0, Number(e.target.value) || 0) })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </label>
        <label className="lbl">
          {t('Pour le')}
          <input type="date" value={goal.deadline} onChange={(e) => api.setProjectGoal({ ...goal, deadline: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        </label>
      </div>
      <div className="goalNow">
        <b>{words.toLocaleString(locale())}</b>
        {goal.words > 0 && <> / {goal.words.toLocaleString(locale())} {t('mots ·')} {Math.floor(pct)} %</>}
        {goal.words > 0 && (
          <div className="bar" role="progressbar" aria-valuenow={Math.floor(pct)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: pct + '%' }} />
          </div>
        )}
        {pace && <p className="small">{pace}</p>}
        {!goal.words && <p className="small">{t('Fixe un nombre de mots et une date : je calcule le rythme à tenir.')}</p>}
      </div>
      <Sparkline project={project} words={words} />
    </div>
  )
}

// La courbe des 30 derniers jours, à partir du nombre de mots noté chaque jour.
function Sparkline({ project, words }: { project: Project; words: number }) {
  const days: { day: string; words: number }[] = []
  let last = 0
  // Le dernier total connu avant la période sert de point de départ.
  const known = Object.keys(project.history).sort()
  const start = new Date(Date.now() - 29 * DAY)
  const startKey = dayKey(start)
  for (const k of known) if (k < startKey) last = project.history[k]
  for (let i = 0; i < 30; i++) {
    const key = dayKey(new Date(start.getTime() + i * DAY))
    if (project.history[key] !== undefined) last = project.history[key]
    days.push({ day: key, words: i === 29 ? words : last })
  }
  if (known.length === 0) return <p className="small spark">{t('La courbe apparaîtra après tes premiers jours d\'écriture.')}</p>

  const W = 300
  const H = 60
  const max = Math.max(...days.map((d) => d.words))
  const min = Math.min(...days.map((d) => d.words))
  const span = Math.max(1, max - min)
  const pts = days.map((d, i) => `${((i / 29) * W).toFixed(1)},${(H - 4 - ((d.words - min) / span) * (H - 8)).toFixed(1)}`)
  const gained = words - days[0].words
  return (
    <figure className="spark">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={t('Nombre de mots sur 30 jours')}>
        <polyline points={pts.join(' ')} fill="none" stroke="var(--blue)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <figcaption className="small">{t('30 derniers jours :')} {gained >= 0 ? '+' : ''}{gained.toLocaleString(locale())} {t('mots')}</figcaption>
    </figure>
  )
}

function dayKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
