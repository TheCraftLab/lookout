import { describe, expect, it } from 'vitest'
import { exerciseProgress } from './exercise'
import type { Project } from '../types'

const project = (content: string, words: number, deadline: string): Project => ({
  id: 'p', name: 'L’escalier', universeId: 'u', history: {}, archived: false,
  goal: { words, deadline },
  chapters: [{ id: 'c', title: 'Un', content, updatedAt: 0, summary: '', status: 'brouillon', notes: [] }],
})
const noon = (d: string) => new Date(d + 'T12:00:00').getTime()

describe('progression d\'un exercice', () => {
  it('compte les mots, le pourcentage et les jours restants', () => {
    const p = exerciseProgress(project('un deux trois quatre', 8, '2027-01-24'), noon('2027-01-20'))
    expect(p.words).toBe(4)
    expect(p.pct).toBe(50)
    expect(p.daysLeft).toBe(4)
    // 4 mots à écrire sur 5 jours (aujourd'hui compris) : 1 par jour
    expect(p.perDay).toBe(1)
  })
  it('le jour même, il reste 0 jour et tout est à écrire aujourd\'hui', () => {
    const p = exerciseProgress(project('un', 11, '2027-01-24'), noon('2027-01-24'))
    expect(p.daysLeft).toBe(0)
    expect(p.perDay).toBe(10)
  })
  it('sans date ni objectif, rien à calculer', () => {
    const p = exerciseProgress(project('un deux', 0, ''))
    expect(p).toMatchObject({ goal: 0, pct: 0, daysLeft: null, perDay: 0 })
  })
  it('objectif dépassé : 100 % au plus', () => {
    expect(exerciseProgress(project('a b c', 2, '')).pct).toBe(100)
  })
})
