// Où en est un exercice : mots écrits, jours restants, rythme pour finir à temps.

import type { Project } from '../types'
import { countWords } from './text'
import { t } from './i18n'

const DAY = 24 * 60 * 60 * 1000

export type ExerciseProgress = {
  words: number
  goal: number // 0 = pas d'objectif
  pct: number // de 0 à 100
  daysLeft: number | null // null = pas de date limite ; 0 = c'est aujourd'hui ; négatif = dépassée
  perDay: number // mots par jour pour finir à temps (0 si rien à calculer)
}

export function exerciseProgress(p: Project, now = Date.now()): ExerciseProgress {
  const words = p.chapters.reduce((s, c) => s + countWords(c.content), 0)
  const goal = p.goal.words
  const pct = goal > 0 ? Math.min(100, Math.round((words / goal) * 100)) : 0
  let daysLeft: number | null = null
  if (p.goal.deadline) {
    const end = new Date(p.goal.deadline + 'T23:59:59').getTime()
    daysLeft = Math.floor((end - now) / DAY)
  }
  const left = goal - words
  const perDay = left > 0 && daysLeft !== null && daysLeft >= 0 ? Math.ceil(left / (daysLeft + 1)) : 0
  return { words, goal, pct, daysLeft, perDay }
}

// « J-53 », « aujourd'hui » ou « date passée »
export function daysLabel(daysLeft: number | null): string {
  if (daysLeft === null) return ''
  if (daysLeft < 0) return t('date passée')
  if (daysLeft === 0) return t('aujourd\'hui')
  return t('J-{n}', { n: daysLeft })
}
