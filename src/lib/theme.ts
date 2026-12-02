// Thème clair ou sombre.
// On pose data-theme="dark" ou "light" sur <html> : toutes les couleurs
// de index.css changent d'un coup (ce sont des variables CSS).

export type ThemeChoice = 'clair' | 'sombre' | 'systeme'

const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)
let stopListening: (() => void) | null = null

export function applyTheme(choice: ThemeChoice): void {
  stopListening?.()
  stopListening = null
  const set = (dark: boolean) => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }
  if (choice !== 'systeme') {
    set(choice === 'sombre')
    return
  }
  // « Comme le système » : on suit l'ordinateur, même s'il change en cours de route.
  const m = media()
  set(Boolean(m?.matches))
  if (m) {
    const onChange = (e: MediaQueryListEvent) => set(e.matches)
    m.addEventListener('change', onChange)
    stopListening = () => m.removeEventListener('change', onChange)
  }
}
