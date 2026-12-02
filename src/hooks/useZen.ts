// Mode « zen » : l'interface disparaît quand on tape,
// et revient quand on bouge la souris. Échap bascule à la main.

import { useEffect, useState } from 'react'

export function useZen() {
  const [zen, setZen] = useState(false)

  useEffect(() => {
    let lastX = -1
    let lastY = -1
    const onMove = (e: MouseEvent) => {
      // On ignore les tout petits mouvements (la main qui frôle la souris).
      if (lastX >= 0 && Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY) > 12) setZen(false)
      lastX = e.clientX
      lastY = e.clientY
    }
    const onKey = (e: KeyboardEvent) => {
      // defaultPrevented : un autre élément (le mode relecture) a déjà utilisé Échap
      if (e.key === 'Escape' && !e.defaultPrevented) setZen((z) => !z)
    }
    // Sur un téléphone ou une tablette, pas de souris : toucher l'écran
    // en dehors du texte fait revenir les outils.
    const onTouch = (e: TouchEvent) => {
      if (!(e.target as HTMLElement).closest?.('.input')) setZen(false)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onTouch, { passive: true })
    // On enlève les écouteurs quand le composant disparaît.
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchstart', onTouch)
    }
  }, [])

  return { zen, enterZen: () => setZen(true), setZen }
}
