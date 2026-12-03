// Les « interrupteurs » des fonctions en cours de développement.
//
// Une nouvelle fonction est fusionnée dans main dès qu'elle tient debout,
// mais éteinte : en production, personne ne la voit. Sur la bêta (image
// :edge) et sur l'aperçu d'une PR (image :pr-N), on peut l'allumer dans
// Réglages > Fonctions en test pour l'essayer.
//
// Quand la fonction est prête : on retire son interrupteur (et les « if »
// qui le testent) et elle part en prod à la release suivante.
//
// Pour ajouter un interrupteur : une ligne dans FLAGS, puis
// `useFlag('mon-id')` dans le composant concerné.

import { useSyncExternalStore } from 'react'

export type Flag = { id: string; label: string; help: string }

// Les fonctions en test en ce moment (libellés traduits à l'affichage).
export const FLAGS: Flag[] = [
  { id: 'univers-v2', label: 'Nouvelle page Univers', help: 'Une page Univers plus claire : la fiche se lit comme un texte, les champs vides deviennent des boutons, et sur téléphone la liste et la fiche sont deux écrans.' },
  { id: 'apercu-fiches', label: 'Aperçu des fiches au survol', help: 'Survole un nom de ton univers dans le texte pour voir sa fiche (#20).' },
]

// Le canal de l'image, donné par le serveur (/api/health) :
// stable = prod, edge = bêta, preview = aperçu d'une PR, dev = sources.
export type Channel = 'stable' | 'edge' | 'preview' | 'dev'
let channel: Channel = 'stable'

const KEY = 'lookout:flags'
let chosen: Record<string, boolean> = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())

function read(): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function setChannel(c: unknown) {
  channel = c === 'edge' || c === 'preview' || c === 'dev' ? c : 'stable'
  emit()
}

// Peut-on allumer des fonctions en test ici ? Jamais en prod.
export const canTest = () => channel !== 'stable'

// Une fonction est-elle allumée ? En prod : non, quoi qu'il arrive.
// Sur l'aperçu d'une PR, tout est allumé par défaut (c'est fait pour ça).
export function isOn(id: string): boolean {
  if (!canTest() || !FLAGS.some((f) => f.id === id)) return false
  return chosen[id] ?? channel === 'preview'
}

export function setFlag(id: string, on: boolean) {
  chosen = { ...chosen, [id]: on }
  try {
    localStorage.setItem(KEY, JSON.stringify(chosen))
  } catch {
    /* navigateur sans stockage : le choix vaut pour cette page seulement */
  }
  emit()
}

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}

// Dans un composant : se redessine quand l'interrupteur change.
export const useFlag = (id: string) => useSyncExternalStore(subscribe, () => isOn(id))
export const useCanTest = () => useSyncExternalStore(subscribe, canTest)

// Pour les tests : déclarer des interrupteurs factices.
export function _setFlagsForTest(list: Flag[]) {
  FLAGS.splice(0, FLAGS.length, ...list)
  chosen = {}
}
