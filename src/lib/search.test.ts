// Tests de « Chercher et remplacer ».
import { describe, expect, it } from 'vitest'
import { findAll, makeSearchRegex, replaceAllIn } from './search'

describe('chercher et remplacer', () => {
  const text = 'Le phare. Les phares. LE PHARE.'
  it('cherche sans tenir compte des majuscules', () => {
    expect(findAll(text, makeSearchRegex('phare', { wholeWord: false, caseSensitive: false }))).toHaveLength(3)
  })
  it('mot entier : « phare » ne trouve pas « phares »', () => {
    expect(findAll(text, makeSearchRegex('phare', { wholeWord: true, caseSensitive: false }))).toHaveLength(2)
  })
  it('majuscules exactes', () => {
    expect(findAll(text, makeSearchRegex('PHARE', { wholeWord: true, caseSensitive: true }))).toHaveLength(1)
  })
  it('remplace partout', () => {
    const re = makeSearchRegex('phare', { wholeWord: true, caseSensitive: true })!
    expect(replaceAllIn('Le phare, un phare.', re, 'fort')).toBe('Le fort, un fort.')
  })
  it('une recherche vide ne trouve rien', () => {
    expect(findAll(text, makeSearchRegex('', { wholeWord: false, caseSensitive: false }))).toHaveLength(0)
  })
})
