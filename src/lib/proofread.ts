// Mode relecture : repère trois petits défauts courants.
// 1. Les répétitions : le même mot deux fois à moins de 40 mots d'écart.
// 2. Les phrases longues : plus de 35 mots.
// 3. Les adverbes en « -ment », souvent remplaçables par un verbe plus fort.
// Ce sont des pistes, pas des fautes : c'est toi qui décides.

import { countWords, splitSentences } from './text'

export type ProofKind = 'repetition' | 'longue' | 'adverbe'
export type ProofIssue = { start: number; end: number; kind: ProofKind; word: string }

const WINDOW = 40 // écart maximum, en mots, pour parler de répétition
const LONG = 35 // nombre de mots d'une phrase longue

// Mots trop courants pour compter comme répétition
const COMMON = new Set(
  `dans pour avec elle elles mais plus comme tout toute tous toutes être avoir fait était étaient avait avaient sont nous vous
  leur leurs sans sous cette quand même aussi très bien encore puis alors dont entre vers chez deux rien faire peut pouvait
  ils lui moins avant après depuis pendant contre leurs quel quelle quels quelles celui celle ceux celles cela ceci rien
  parce donc ainsi jamais toujours déjà là-bas votre notre autre autres même mêmes sur une des les aux qui que quoi`.split(/\s+/),
)

// Mots en « -ment » qui ne sont pas des adverbes
const NOT_ADVERBS = new Set(
  `moment moments comment élément éléments gouvernement mouvement mouvements appartement sentiment sentiments monument document
  documents argument arguments instrument instruments segment ciment froment serment jument tourment tourments logement bâtiment
  bâtiments vêtement vêtements aliment testament régiment parlement département événement évènement événements traitement
  changement changements commencement enseignement équipement paiement roulement raisonnement comportement développement
  établissement lancement fonctionnement claquement grondement grincement craquement battement battements gémissement
  hurlement rugissement sifflement frottement mugissement aboiement tremblement isolement règlement châtiment piment firmament
  ornement agrément jugement mécontentement étonnement encouragement emplacement enterrement enlèvement événement`.split(/\s+/),
)
// Après ces mots, un mot en « -ment » est un nom (« un claquement »)
const DETERMINERS = new Set(`le la l un une du de d des les ce cet son sa ses mon ma mes ton ta tes leur leurs notre votre au aux`.split(' '))

export function proofread(text: string): ProofIssue[] {
  const issues: ProofIssue[] = []
  const words = [...text.matchAll(/\p{L}+/gu)].map((m) => ({ w: m[0], start: m.index ?? 0 }))

  // 1. Répétitions
  const lastSeen = new Map<string, number>() // mot → rang de sa dernière apparition
  const marked = new Set<number>()
  words.forEach(({ w }, i) => {
    const lower = w.toLowerCase()
    // On ignore les mots courts, courants, et ceux qui commencent par une
    // majuscule (souvent des noms propres, qu'on répète forcément).
    if (lower.length < 4 || COMMON.has(lower) || w[0] !== lower[0]) return
    const prev = lastSeen.get(lower)
    if (prev !== undefined && i - prev <= WINDOW) {
      marked.add(prev)
      marked.add(i)
    }
    lastSeen.set(lower, i)
  })
  for (const i of marked) issues.push({ start: words[i].start, end: words[i].start + words[i].w.length, kind: 'repetition', word: words[i].w.toLowerCase() })

  // 2. Phrases longues
  for (const s of splitSentences(text)) {
    const sentence = text.slice(s.start, s.end)
    if (countWords(sentence) > LONG) {
      const lead = sentence.length - sentence.trimStart().length
      issues.push({ start: s.start + lead, end: s.start + sentence.trimEnd().length, kind: 'longue', word: '' })
    }
  }

  // 3. Adverbes en -ment
  words.forEach(({ w, start }, i) => {
    const lower = w.toLowerCase()
    if (lower.length < 6 || !lower.endsWith('ment') || NOT_ADVERBS.has(lower)) return
    if (i > 0 && DETERMINERS.has(words[i - 1].w.toLowerCase())) return
    issues.push({ start, end: start + w.length, kind: 'adverbe', word: lower })
  })

  return issues.sort((a, b) => a.start - b.start)
}
