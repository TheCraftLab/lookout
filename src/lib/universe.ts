// Outils pour l'univers : les champs de chaque type de fiche,
// la reconnaissance des noms dans le texte, les images.

import type { Entry, EntryType } from '../types'
import { getLang, t } from './i18n'

export const TYPES: { type: EntryType; label: string; one: string; color: string }[] = [
  { type: 'personnage', label: 'Personnages', one: 'Personnage', color: '#1f3fbf' },
  { type: 'lieu', label: 'Lieux', one: 'Lieu', color: '#0f766e' },
  { type: 'objet', label: 'Objets', one: 'Objet', color: '#b45309' },
  { type: 'evenement', label: 'Événements', one: 'Événement', color: '#d9480f' },
  { type: 'concept', label: 'Glossaire', one: 'Glossaire', color: '#7a4fbf' },
]

// Les types avec leurs libellés dans la langue choisie.
export const types = () => TYPES.map((x) => ({ ...x, label: t(x.label), one: t(x.one) }))
export const typeInfo = (type: EntryType) => types().find((x) => x.type === type)!

// Les champs à remplir, selon le type de fiche : [clé, libellé]
export const FIELDS: Record<EntryType, [string, string][]> = {
  personnage: [
    ['role', 'Rôle'],
    ['age', 'Âge, date de naissance'],
    ['apparence', 'Apparence'],
    ['caractere', 'Caractère'],
    ['motivation', 'Motivation'],
    ['secret', 'Secret'],
    ['evolution', "Évolution dans l'histoire"],
    ['notes', 'Notes libres'],
  ],
  lieu: [
    ['description', 'Description'],
    ['ambiance', 'Ambiance, sons, odeurs'],
    ['notes', 'Notes libres'],
  ],
  objet: [
    ['description', 'Description'],
    ['origine', 'Origine'],
    ['notes', 'Notes libres'],
  ],
  evenement: [
    ['description', 'Ce qui se passe'],
    ['consequences', 'Conséquences'],
    ['notes', 'Notes libres'],
  ],
  concept: [
    ['definition', 'Définition'],
    ['regles', 'Règles, ce qui est vrai ou faux'],
    ['notes', 'Notes libres'],
  ],
}

// Le résumé d'une fiche, pour les listes : le premier champ rempli.
export function entrySubtitle(e: Entry): string {
  for (const [key] of FIELDS[e.type]) if (e.fields[key]?.trim()) return e.fields[key].trim().split('\n')[0]
  return typeInfo(e.type).one
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || '?'
  )
}

// ---------- Reconnaissance des noms ----------

export type NameMatch = { start: number; end: number; entryId: string }

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Le prénom d'un personnage : le premier mot de son nom (« Elias » pour
// « Elias Rourke »). Vide si le nom n'a qu'un mot.
export function firstName(e: Entry): string {
  if (e.type !== 'personnage') return ''
  const words = e.name.trim().split(/\s+/)
  return words.length > 1 && words[0].length >= 2 ? words[0] : ''
}

// Prépare un « détecteur » de noms pour une liste de fiches.
// On le crée une fois (useMemo) et on s'en sert à chaque frappe.
export function makeNameFinder(entries: Entry[]): (text: string) => NameMatch[] {
  const terms = entries
    .flatMap((e) => [e.name, ...e.aliases].map((t) => ({ t: t.trim(), id: e.id })))
    .filter((x) => x.t.length >= 2)
    // Les noms les plus longs d'abord : « Frank Hanlon » passe avant « Frank ».
    .sort((a, b) => b.t.length - a.t.length)
  if (terms.length === 0) return () => []

  // Un surnom écrit en minuscule (« le guetteur ») doit aussi être trouvé
  // en début de phrase (« Le guetteur »). On n'ignore pas toute la casse :
  // une Rose (personnage) ne doit pas être trouvée dans « une rose ».
  // Le prénom seul d'un personnage est reconnu aussi, sans avoir à l'écrire
  // dans les surnoms. Il passe après les vrais noms et surnoms : si une autre
  // fiche s'appelle déjà « Elias », c'est elle qui gagne.
  for (const e of entries) {
    const f = firstName(e)
    if (f) terms.push({ t: f, id: e.id })
  }
  const byTerm = new Map<string, string>()
  for (const x of terms) {
    const capital = x.t[0].toUpperCase() + x.t.slice(1)
    for (const v of [x.t, capital]) if (!byTerm.has(v)) byTerm.set(v, x.id)
  }

  // (?<![\p{L}\p{N}]) et (?![\p{L}\p{N}]) : le nom doit être un mot entier
  // (« Eli » ne doit pas être trouvé dans « Elias »). Le « u » gère les accents.
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...byTerm.keys()].map(escapeRegex).join('|')})(?![\\p{L}\\p{N}])`, 'gu')

  return (text: string) => {
    const out: NameMatch[] = []
    for (const m of text.matchAll(re)) {
      const start = m.index ?? 0
      out.push({ start, end: start + m[0].length, entryId: byTerm.get(m[0])! })
    }
    return out
  }
}

// Combien de fois chaque fiche apparaît dans un texte.
export function countNames(matches: NameMatch[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const m of matches) counts.set(m.entryId, (counts.get(m.entryId) ?? 0) + 1)
  return counts
}

// ---------- Images ----------

// Réduit une image à 360 px de large en JPEG, pour qu'elle prenne peu de place
// dans la sauvegarde (quelques dizaines de Ko au lieu de plusieurs Mo).
export function resizeImage(file: File, max = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => reject(new Error('image illisible'))
    img.src = url
  })
}

// ---------- Dates des événements ----------

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "1983-10-12" → "12 oct. 1983" ; "1983-10" → "oct. 1983" ; "1983" → "1983"
export function formatEventDate(d: string): string {
  const m = d.match(/^(-?\d{1,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/)
  if (!m) return d
  const [, y, mo, da] = m
  const MONTHS = getLang() === 'en' ? MONTHS_EN : MONTHS_FR
  if (da) return `${Number(da)} ${MONTHS[Number(mo) - 1] ?? ''} ${y}`
  if (mo) return `${MONTHS[Number(mo) - 1] ?? ''} ${y}`
  return y
}

// Pour trier les événements : "1983-10" devient 1983.75 environ.
export function dateValue(d: string): number | null {
  const m = d.match(/^(-?\d{1,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/)
  if (!m) return null
  return Number(m[1]) + (Number(m[2] ?? 1) - 1) / 12 + (Number(m[3] ?? 1) - 1) / 372
}

// Des exemples de liens selon le type des deux fiches (de cette fiche vers
// l'autre). Ils servent d'exemple dans le champ et de boutons à un clic :
// un objet n'est pas « l'ancien collègue » de quelqu'un.
export function relationSuggestions(from: EntryType, to: EntryType): string[] {
  switch (`${from}>${to}`) {
    case 'personnage>personnage': return [t('frère ou sœur de'), t('ami de'), t('ancien collègue de'), t('rival de')]
    case 'personnage>lieu': return [t('habite'), t('travaille à'), t('est né à')]
    case 'personnage>objet': return [t('possède'), t('a perdu'), t('cherche')]
    case 'personnage>evenement': return [t('a vécu'), t('a causé'), t('témoin de')]
    case 'personnage>concept': return [t('croit à'), t('connaît')]
    case 'lieu>personnage': return [t('habité par'), t('gardé par')]
    case 'lieu>lieu': return [t('se trouve dans'), t('proche de')]
    case 'lieu>objet': return [t('abrite'), t('cache')]
    case 'lieu>evenement': return [t('théâtre de')]
    case 'objet>personnage': return [t('appartient à'), t('trouvé par'), t('fabriqué par')]
    case 'objet>lieu': return [t('rangé dans'), t('trouvé à')]
    case 'objet>objet': return [t('va avec'), t('fait partie de')]
    case 'objet>evenement': return [t('utilisé pendant'), t('trace de')]
    case 'evenement>personnage': return [t('implique'), t('vécu par')]
    case 'evenement>lieu': return [t('a eu lieu à')]
    case 'evenement>evenement': return [t('avant'), t('après'), t('cause de')]
    default: return [t('lié à'), t('en rapport avec')]
  }
}
