import { describe, expect, test } from 'vitest'
import { diffStats, diffText, type DiffPart } from './diff'

// Recolle un côté du résultat : sans les ajouts (avant) ou sans les retraits (après).
const side = (parts: DiffPart[], drop: 'add' | 'del') => parts.filter((p) => p.kind !== drop).map((p) => p.text).join('')

describe('comparer deux versions (#22)', () => {
  test('textes identiques : rien de changé', () => {
    expect(diffText('Elias monta au phare.', 'Elias monta au phare.')).toEqual([{ kind: 'same', text: 'Elias monta au phare.' }])
  })

  test('un mot remplacé', () => {
    const parts = diffText('Elias monta au phare.', 'Elias descendit au phare.')
    expect(parts.filter((p) => p.kind === 'del').map((p) => p.text.trim())).toEqual(['monta'])
    expect(parts.filter((p) => p.kind === 'add').map((p) => p.text.trim())).toEqual(['descendit'])
    expect(diffStats(parts)).toEqual({ added: 1, removed: 1 })
  })

  test('un paragraphe ajouté au milieu, le reste intact', () => {
    const a = 'Premier.\nTroisième.\n'
    const b = 'Premier.\nDeuxième, tout neuf.\nTroisième.\n'
    const parts = diffText(a, b)
    expect(side(parts, 'add')).toBe(a)
    expect(side(parts, 'del')).toBe(b)
    expect(diffStats(parts)).toEqual({ added: 3, removed: 0 })
  })

  test('on retrouve toujours les deux textes, même très changés', () => {
    const a = 'La nuit tombait sur la tour.\nLe guetteur veillait.\n\nRien ne bougeait.'
    const b = 'Le jour se levait sur la tour.\n\nRien ne bougeait, sauf le vent.\nFin.'
    const parts = diffText(a, b)
    expect(side(parts, 'add')).toBe(a)
    expect(side(parts, 'del')).toBe(b)
  })

  test('depuis un texte vide, tout est ajouté', () => {
    expect(diffText('', 'Un début.')).toEqual([{ kind: 'add', text: 'Un début.' }])
    expect(diffText('Une fin.', '')).toEqual([{ kind: 'del', text: 'Une fin.' }])
  })

  test('un long chapitre reste rapide', () => {
    const para = (i: number) => `Paragraphe ${i} avec quelques mots pour faire du volume.\n`
    const a = Array.from({ length: 2000 }, (_, i) => para(i)).join('')
    const b = a.replace('Paragraphe 1000 avec', 'Paragraphe mille avec')
    const t0 = performance.now()
    const parts = diffText(a, b)
    expect(performance.now() - t0).toBeLessThan(1000)
    expect(diffStats(parts)).toEqual({ added: 1, removed: 1 })
  })

  test('une réécriture complète d\'un long chapitre ne fige pas l\'onglet', () => {
    const a = Array.from({ length: 5000 }, (_, i) => `Ligne ${i} du premier jet.\n`).join('')
    const b = Array.from({ length: 5000 }, (_, i) => `Phrase ${i} toute nouvelle.\n`).join('')
    const t0 = performance.now()
    const parts = diffText(a, b)
    expect(performance.now() - t0).toBeLessThan(3000)
    expect(side(parts, 'add')).toBe(a)
    expect(side(parts, 'del')).toBe(b)
  })
})
