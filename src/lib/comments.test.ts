import { describe, expect, test } from 'vitest'
import { locateQuote, threadsOf, type Comment } from './comments'

const c = (id: number, parentId: number | null, chapterId = 'ch1'): Comment => ({
  id, chapterId, authorId: 2, authorName: 'Léa', parentId, quote: 'phare', pos: 0, text: 't' + id, resolved: false, createdAt: id,
})

describe('commentaires du relecteur (#21)', () => {
  test('les fils du chapitre, avec leurs réponses', () => {
    const th = threadsOf([c(1, null), c(2, 1), c(3, null, 'ch2'), c(4, 1)], 'ch1')
    expect(th).toHaveLength(1)
    expect(th[0].root.id).toBe(1)
    expect(th[0].replies.map((r) => r.id)).toEqual([2, 4])
  })

  test('le passage cité est retrouvé au plus près de sa position', () => {
    const text = 'Le phare. Plus loin, le phare encore.'
    expect(locateQuote(text, 'phare', 0)).toEqual({ start: 3, end: 8 })
    expect(locateQuote(text, 'phare', 30)).toEqual({ start: 24, end: 29 })
  })

  test('un passage qui a disparu du texte n\'est plus surligné', () => {
    expect(locateQuote('Tout a changé.', 'phare', 0)).toBeNull()
    expect(locateQuote('Le phare.', '', 0)).toBeNull()
  })
})
