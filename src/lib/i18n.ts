// Traduction de l'interface (français et anglais).
//
// Le principe : on écrit le texte en français directement dans le code,
// entouré de t(...). Si la langue choisie est l'anglais, t() va chercher
// la traduction dans le dictionnaire « en.ts ». S'il n'y en a pas,
// le français s'affiche (et la console le signale pendant le développement).
//
//   t('Se connecter')                     → « Log in » en anglais
//   t('Bonjour {name}', { name: 'Léa' })  → « Hello Léa »

import { EN } from './en'

export type Lang = 'fr' | 'en'

let current: Lang = 'fr'

export function setLang(lang: Lang) {
  current = lang === 'en' ? 'en' : 'fr'
  if (typeof document !== 'undefined') document.documentElement.lang = current
}

export const getLang = (): Lang => current

// Pour les dates et les nombres : « 1 234 » en français, « 1,234 » en anglais.
export const locale = () => (current === 'en' ? 'en-GB' : 'fr-FR')

const missing = new Set<string>()

export function t(fr: string, vars?: Record<string, string | number>): string {
  let text = fr
  if (current === 'en') {
    const en = EN[fr]
    if (en !== undefined) text = en
    else if (import.meta.env.DEV && !missing.has(fr)) {
      missing.add(fr)
      console.warn('Traduction manquante :', fr)
    }
  }
  if (vars) text = text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all))
  return text
}
