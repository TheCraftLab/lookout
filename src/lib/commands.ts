// Les commandes de la palette (Ctrl+P), et la recherche dans leur liste.

export type Command = {
  id: string
  group: string // le titre du groupe (déjà traduit)
  label: string // déjà traduit
  hint?: string // un petit texte gris à droite
  keys?: string // le raccourci clavier, s'il y en a un
  words?: string // d'autres mots qui doivent la trouver (« dark » pour le thème…)
  run: () => void
}

// « Thème » → « theme » : on compare sans accents ni majuscules.
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Garde les commandes qui contiennent chacun des mots tapés.
export function filterCommands(list: Command[], query: string): Command[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return list
  return list.filter((c) => {
    const hay = fold(`${c.label} ${c.group} ${c.hint ?? ''} ${c.words ?? ''}`)
    return words.every((w) => hay.includes(w))
  })
}
