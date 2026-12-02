// Tests de la reconnaissance des noms des fiches dans le texte.
import { describe, expect, it } from 'vitest'
import type { Entry } from '../types'
import { countNames, dateValue, firstName, formatEventDate, makeNameFinder } from './universe'

const entry = (id: string, name: string, type: Entry['type'] = 'personnage', aliases: string[] = []): Entry => ({
  id, type, name, aliases, fields: {}, relations: [], image: '', date: '', updatedAt: 0,
})

const found = (entries: Entry[], text: string) => makeNameFinder(entries)(text).map((m) => text.slice(m.start, m.end))

describe('makeNameFinder', () => {
  const elias = entry('e', 'Elias Rourke', 'personnage', ['le guetteur'])
  const phare = entry('p', 'Phare', 'lieu')

  it('trouve le nom complet, le prénom seul et le surnom', () => {
    expect(found([elias], 'Elias Rourke arrive. Elias sourit. Le guetteur veille.')).toEqual(['Elias Rourke', 'Elias', 'Le guetteur'])
  })
  it('ne trouve pas un nom à l’intérieur d’un autre mot', () => {
    expect(found([entry('x', 'Eli')], 'Elias et Eli')).toEqual(['Eli'])
  })
  it('respecte la majuscule : une Rose n’est pas « une rose »', () => {
    expect(found([entry('r', 'Rose')], 'Rose cueille une rose.')).toEqual(['Rose'])
  })
  it('donne la priorité à une vraie fiche sur un prénom', () => {
    const autreElias = entry('a', 'Elias', 'lieu')
    const m = makeNameFinder([elias, autreElias])('Elias')
    expect(m[0].entryId).toBe('a')
  })
  it('compte les apparitions de chaque fiche', () => {
    const counts = countNames(makeNameFinder([elias, phare])('Elias monta au Phare. Elias redescendit.'))
    expect(counts.get('e')).toBe(2)
    expect(counts.get('p')).toBe(1)
  })
})

describe('firstName', () => {
  it('prend le premier mot pour un personnage', () => {
    expect(firstName(entry('e', 'Elias Rourke'))).toBe('Elias')
  })
  it('rien pour un nom d’un seul mot ou un lieu', () => {
    expect(firstName(entry('e', 'Elias'))).toBe('')
    expect(firstName(entry('p', 'Grand Phare', 'lieu'))).toBe('')
  })
})

describe('dates des événements', () => {
  it('écrit une date lisible', () => {
    expect(formatEventDate('1983-10-12')).toBe('12 oct. 1983')
    expect(formatEventDate('1983')).toBe('1983')
  })
  it('range les dates dans l’ordre', () => {
    expect(dateValue('1983-10')!).toBeGreaterThan(dateValue('1983-02')!)
    expect(dateValue('pas une date')).toBeNull()
  })
})
