// Un bouton « ⋯ » qui ouvre un petit menu d'actions.
// Un clic ailleurs ou Échap le referme. Chaque action peut afficher son
// raccourci clavier à droite, pour qu'on l'apprenne en passant.

import { useEffect, useRef, useState } from 'react'
import { IconDots } from './Icons'

export type MenuItem = { label: string; onClick: () => void; keys?: string; danger?: boolean } | 'sep'

type Props = {
  label: string // ce que lit un lecteur d'écran (« Actions du projet »…)
  items: MenuItem[]
  className?: string
  align?: 'left' | 'right'
  icon?: React.ReactNode
}

export function PopMenu({ label, items, className = '', align = 'right', icon }: Props) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  // Dans la colonne de gauche (qui défile), le menu se place par rapport à
  // la fenêtre, sinon il serait coupé au bord de la colonne.
  const [at, setAt] = useState<React.CSSProperties | undefined>(undefined)
  const toggle = () => {
    if (!open && align === 'left' && box.current) {
      const r = box.current.getBoundingClientRect()
      setAt({ position: 'fixed', top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 258)) })
    }
    setOpen((o) => !o)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    // Échap ferme le menu, sans toucher au mode zen (on passe avant lui).
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <span className={`popMenu ${className}`} ref={box}>
      <button
        className="ico"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        {icon ?? <IconDots />}
      </button>
      {open && (
        <div
          className={`menu ${align}`}
          style={at}
          role="menu"
          aria-label={label}
        >
          {items.map((it, i) =>
            it === 'sep' ? (
              <div key={i} className="menuSep" />
            ) : (
              <button
                key={i}
                role="menuitem"
                className={it.danger ? 'danger' : ''}
                onClick={() => {
                  setOpen(false)
                  it.onClick()
                }}
              >
                <span>{it.label}</span>
                {it.keys && <kbd>{it.keys}</kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </span>
  )
}
