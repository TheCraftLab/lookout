// Le verrou d'un chapitre partagé en écriture.
//
// On ne le prend que quand on écrit : à la première frappe, puis on le
// renouvelle tant qu'on tape. Après une minute sans frappe, on le rend, pour
// que l'autre puisse écrire à son tour. Le reste du temps, on regarde
// seulement (toutes les 15 s) si quelqu'un d'autre écrit : « holder » donne
// alors son nom, et le chapitre s'affiche en lecture seule.

import { useCallback, useEffect, useRef, useState } from 'react'
import { releaseLock, takeLock, type LockTarget } from '../lib/shares'

const IDLE_MS = 60_000 // sans frappe depuis une minute : on rend le verrou
const TICK_MS = 15_000

export function useChapterLock(target: LockTarget | null) {
  const [holder, setHolder] = useState<string | null>(null)
  const key = target ? `${target.ownerId}/${target.projectId}/${target.chapterId}` : ''
  const targetRef = useRef(target)
  targetRef.current = target
  const keyRef = useRef(key)
  keyRef.current = key
  const mine = useRef(false) // je tiens le verrou
  const typedAt = useRef(0)
  const asking = useRef(false)

  // Demande le verrou (peek = juste regarder).
  const ask = useCallback(async (peek: boolean) => {
    const t = targetRef.current
    const k = keyRef.current
    if (!t || (!peek && asking.current)) return
    if (!peek) asking.current = true
    try {
      const r = await takeLock({ ...t, peek })
      if (keyRef.current !== k) return // on a changé de chapitre entre-temps
      setHolder(r.ok ? null : (r.holder ?? '?'))
      if (!peek) mine.current = r.ok
    } catch {
      /* hors ligne : on garde l'état actuel */
    } finally {
      if (!peek) asking.current = false
    }
  }, [])

  useEffect(() => {
    setHolder(null)
    mine.current = false
    typedAt.current = 0
    if (!target) return
    void ask(true)
    const id = setInterval(() => {
      const t = targetRef.current
      if (!t) return
      const active = Date.now() - typedAt.current < IDLE_MS
      if (active) void ask(false)
      else if (mine.current) {
        mine.current = false
        void releaseLock(t).catch(() => {})
      } else void ask(true)
    }, TICK_MS)
    const t = target
    return () => {
      clearInterval(id)
      if (mine.current) void releaseLock(t).catch(() => {})
      mine.current = false
    }
    // « key » résume la cible : on ne relance que si le chapitre change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ask])

  // À appeler à chaque frappe.
  const typing = useCallback(() => {
    typedAt.current = Date.now()
    if (!mine.current) void ask(false)
  }, [ask])

  return { holder, typing }
}
