// Les petites icônes de l'interface, dessinées en SVG (aucune image à charger).
// Elles prennent la couleur du texte autour (currentColor).

type P = { size?: number }

const line = (size: number, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const IconCards = ({ size = 20 }: P) => line(size, <><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="12" cy="10" r="3" /><path d="M7 18c1-2.5 3-3.5 5-3.5s4 1 5 3.5" /></>)
export const IconSearch = ({ size = 20 }: P) => line(size, <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>)
export const IconNote = ({ size = 20 }: P) => line(size, <><path d="M5 4h14v12l-4 4H5z" /><path d="M15 20v-4h4" /><path d="M8 9h8M8 13h5" /></>)
export const IconCheck = ({ size = 20 }: P) => line(size, <path d="m4 12 5 5L20 6" />)
export const IconPencil = ({ size = 16 }: P) => line(size, <path d="M4 20h4L19 9l-4-4L4 16z" />)
export const IconClock = ({ size = 16 }: P) => line(size, <><circle cx="12" cy="13" r="7" /><path d="M12 9v4l2 2M10 3h4" /></>)
export const IconDots = ({ size = 20 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
  </svg>
)

// Le logo de Lookout (le même que l'icône de l'onglet).
export const Logo = ({ size = 26 }: P) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="11" fill="#1f3fbf" />
    <path d="M16 40 21 18h6l5 22" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M18.6 29h10.8M17.4 34.5h13.2" stroke="#fff" strokeWidth="2" />
    <rect x="18" y="11" width="12" height="7" rx="1.5" fill="#fff" />
    <path d="M15 11 24 6l9 5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
    <circle cx="24" cy="14.5" r="1.8" fill="#d9480f" />
  </svg>
)
