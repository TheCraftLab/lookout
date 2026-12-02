// Tests du mode relecture.
import { describe, expect, it } from 'vitest'
import { proofread } from './proofread'

const kinds = (text: string) => proofread(text).map((i) => `${i.kind}:${i.word}`)

describe('proofread', () => {
  it('repère un mot répété de près', () => {
    expect(kinds('Le bateau avançait. Le bateau tanguait.')).toContain('repetition:bateau')
  })
  it('repère les adverbes en -ment, mais pas « moment »', () => {
    const k = kinds('Il marchait lentement à ce moment.')
    expect(k).toContain('adverbe:lentement')
    expect(k.some((x) => x.endsWith(':moment'))).toBe(false)
  })
  it('repère une phrase trop longue', () => {
    const longue = Array.from({ length: 40 }, (_, i) => `mot${i}`).join(' ') + '.'
    expect(proofread(longue).some((i) => i.kind === 'longue')).toBe(true)
  })
  it('ne dit rien sur un texte court et propre', () => {
    expect(proofread('Elias monta au phare.')).toEqual([])
  })
})
