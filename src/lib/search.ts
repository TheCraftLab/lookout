// Chercher et remplacer.
// On transforme ce que tu cherches en « expression régulière » (RegExp) :
// un petit langage qui sait trouver un texte, avec ou sans majuscules,
// en mot entier ou non.

export type SearchOptions = { wholeWord: boolean; caseSensitive: boolean }
export type Hit = { start: number; end: number }

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function makeSearchRegex(query: string, opts: SearchOptions): RegExp | null {
  if (!query) return null
  let source = escapeRegex(query)
  // Mot entier : pas de lettre ni de chiffre juste avant ou juste après.
  if (opts.wholeWord) source = `(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`
  return new RegExp(source, opts.caseSensitive ? 'gu' : 'giu')
}

export function findAll(text: string, re: RegExp | null): Hit[] {
  if (!re) return []
  return [...text.matchAll(re)].map((m) => ({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }))
}

// Remplace tout. « () => replacement » : sinon les $1, $& du texte
// de remplacement seraient compris comme des codes spéciaux.
export function replaceAllIn(text: string, re: RegExp, replacement: string): string {
  return text.replace(re, () => replacement)
}

// Remplace un seul résultat, à une position précise.
export function replaceOne(text: string, hit: Hit, replacement: string): string {
  return text.slice(0, hit.start) + replacement + text.slice(hit.end)
}

// Un extrait autour du résultat, pour la liste : « …avant [trouvé] après… »
export function snippet(text: string, hit: Hit, around = 40) {
  const from = Math.max(0, hit.start - around)
  const to = Math.min(text.length, hit.end + around)
  const clean = (s: string) => s.replace(/\s+/g, ' ')
  return {
    before: (from > 0 ? '…' : '') + clean(text.slice(from, hit.start)),
    match: text.slice(hit.start, hit.end),
    after: clean(text.slice(hit.end, to)) + (to < text.length ? '…' : ''),
  }
}
