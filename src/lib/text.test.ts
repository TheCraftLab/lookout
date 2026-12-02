// Tests des outils sur le texte. Lance-les avec : npm test
import { describe, expect, it } from 'vitest'
import { activeSegment, countWords, splitSentences, stripMarkdown } from './text'

describe('countWords', () => {
  it('compte les mots d’une phrase', () => {
    expect(countWords('Elias monta au phare.')).toBe(4)
  })
  it('garde les mots avec apostrophe et accents', () => {
    expect(countWords("L'été, aujourd’hui, déjà")).toBe(3)
  })
  it('ignore les symboles Markdown', () => {
    expect(countWords('# Titre\n**gras** et *italique*')).toBe(4)
  })
  it('renvoie 0 pour un texte vide', () => {
    expect(countWords('   ')).toBe(0)
  })
})

describe('splitSentences et activeSegment', () => {
  it('trouve la phrase où se trouve le curseur', () => {
    const text = 'Première phrase. Deuxième phrase ici.'
    const seg = activeSegment(splitSentences(text), text.indexOf('Deuxième') + 3)
    expect(seg && text.slice(seg.start, seg.end).trim()).toBe('Deuxième phrase ici.')
  })
})

describe('stripMarkdown', () => {
  it('retire le gras, l’italique et les titres', () => {
    expect(stripMarkdown('# Titre\n**gras** *ital*')).toBe('Titre\ngras ital')
  })
})
