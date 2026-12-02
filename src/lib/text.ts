// Outils sur le texte : compter les mots, trouver les phrases,
// repérer le Markdown. Ce sont des fonctions « pures » :
// même entrée = même sortie, faciles à tester.

export function countWords(text: string): number {
  const words = text
    .replace(/[#*_>`-]/g, ' ') // on ignore les symboles Markdown
    .match(/[\p{L}\p{N}'’]+/gu) // une suite de lettres ou chiffres = un mot
  return words ? words.length : 0
}

// Un « segment » est un morceau de texte : une phrase ou un paragraphe.
export type Segment = { start: number; end: number }

// Découpe le texte en phrases. Une phrase se termine par . ! ? ou …
// suivi d'un espace, ou par un retour à la ligne.
export function splitSentences(text: string): Segment[] {
  const segments: Segment[] = []
  const re = /[^\n.!?…]*(?:[.!?…]+["»”’)]*\s*|\n+|$)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    if (match[0] === '') {
      re.lastIndex++ // évite une boucle infinie sur une chaîne vide
      if (re.lastIndex > text.length) break
      continue
    }
    segments.push({ start: match.index, end: match.index + match[0].length })
  }
  return segments
}

// Découpe le texte en paragraphes (séparés par une ligne vide).
export function splitParagraphs(text: string): Segment[] {
  const segments: Segment[] = []
  const re = /[\s\S]*?(?:\n\s*\n|$)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    if (match[0] === '') {
      re.lastIndex++
      if (re.lastIndex > text.length) break
      continue
    }
    segments.push({ start: match.index, end: match.index + match[0].length })
  }
  return segments
}

// Trouve le segment qui contient le curseur.
// Chaque segment va de start (inclus) à end (exclu).
// Si le curseur est tout au bout du texte, on prend le dernier segment.
export function activeSegment(segments: Segment[], caret: number): Segment | null {
  for (const s of segments) {
    if (caret >= s.start && caret < s.end) return s
  }
  return segments[segments.length - 1] ?? null
}

// Une « plage de style » Markdown : de start à end, avec une classe CSS.
export type StyleRange = { start: number; end: number; cls: string; tag?: string }

// Repère le Markdown léger : # titres, **gras**, *italique*.
// Les symboles (#, **, *) gardent leur place mais deviennent pâles :
// comme la police est à chasse fixe, tout reste bien aligné.
export function markdownRanges(text: string): StyleRange[] {
  const ranges: StyleRange[] = []

  for (const m of text.matchAll(/^(#{1,6} )(.*)$/gm)) {
    const start = m.index ?? 0
    ranges.push({ start, end: start + m[1].length, cls: 'md-mark' })
    ranges.push({ start, end: start + m[0].length, cls: 'md-h' })
  }
  for (const m of text.matchAll(/\*\*([^*\n]+)\*\*/g)) {
    const start = m.index ?? 0
    const end = start + m[0].length
    ranges.push({ start, end: start + 2, cls: 'md-mark' })
    ranges.push({ start: end - 2, end, cls: 'md-mark' })
    ranges.push({ start, end, cls: 'md-b' })
  }
  for (const m of text.matchAll(/(?<!\*)\*([^*\n]+)\*(?!\*)/g)) {
    const start = m.index ?? 0
    const end = start + m[0].length
    ranges.push({ start, end: start + 1, cls: 'md-mark' })
    ranges.push({ start: end - 1, end, cls: 'md-mark' })
    ranges.push({ start, end, cls: 'md-i' })
  }
  return ranges
}

// Enlève le Markdown, pour l'export en .txt.
export function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6} /gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
}
