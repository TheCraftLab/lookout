// La synchronisation avec le serveur de Lookout.
// - À chaque modification : on envoie les textes, 1,5 seconde après la dernière frappe.
// - Si un autre appareil a écrit entre-temps : on fusionne, puis on renvoie.
// - Quand tu reviens sur l'onglet : on regarde s'il y a du nouveau.
// - Serveur injoignable : tu continues d'écrire (copie locale), on réessaie toutes les 30 s.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Library } from '../types'
import { ApiError } from '../lib/api'
import { merge, pull, push } from '../lib/sync'
import { quickHash, saveSyncMeta } from '../lib/storage'

export type SyncStatus = 'syncing' | 'synced' | 'offline'

type Options = {
  lib: Library
  replace: (l: Library) => void
  revision: number // révision du serveur au démarrage
  serverJson: string // ce que le serveur avait au démarrage (pour ne pas le renvoyer)
  onLoggedOut: () => void // session expirée
}

export function useSync({ lib, replace, revision: startRevision, serverJson, onLoggedOut }: Options) {
  const [status, setStatus] = useState<SyncStatus>('synced')
  const [syncedAt, setSyncedAt] = useState<Date | null>(new Date())
  const [retry, setRetry] = useState(0) // change pour relancer un envoi
  const revision = useRef(startRevision)
  const lastSent = useRef(serverJson) // dernier contenu connu du serveur
  const libRef = useRef(lib)
  libRef.current = lib

  const markSynced = (rev: number, json: string) => {
    revision.current = rev
    lastSent.current = json
    saveSyncMeta({ revision: rev, hash: quickHash(json) })
    setSyncedAt(new Date())
    setStatus('synced')
  }
  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) onLoggedOut()
    else setStatus('offline')
  }

  // Envoi après chaque modification
  useEffect(() => {
    const json = JSON.stringify(lib)
    if (json === lastSent.current) return
    const timer = setTimeout(async () => {
      setStatus('syncing')
      try {
        const r = await push(lib, revision.current)
        if (r.ok) markSynced(r.revision, json)
        else if (r.server.library) {
          // Conflit : on fusionne, et la fusion repartira au prochain passage.
          // libRef (et non lib) : ce qui a été tapé pendant l'envoi n'est pas perdu.
          revision.current = r.server.revision
          lastSent.current = JSON.stringify(r.server.library)
          replace(merge(libRef.current, r.server.library))
        } else {
          // Le serveur n'a plus rien pour ce compte (restauration d'une
          // sauvegarde plus ancienne) : on renvoie tout depuis sa révision.
          revision.current = r.server.revision
          lastSent.current = ''
          setRetry((n) => n + 1)
        }
      } catch (e) {
        fail(e)
      }
    }, 1500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, retry])

  // Récupère ce que les autres appareils ont écrit.
  const pullNow = useCallback(async () => {
    try {
      const server = await pull()
      if (server.library && server.revision !== revision.current) {
        revision.current = server.revision
        lastSent.current = JSON.stringify(server.library)
        replace(merge(libRef.current, server.library))
      }
      // Le serveur répond : s'il reste des modifications à envoyer, on relance l'envoi.
      if (JSON.stringify(libRef.current) !== lastSent.current) setRetry((n) => n + 1)
      else {
        setStatus('synced')
        setSyncedAt(new Date())
      }
    } catch (e) {
      fail(e)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Un onglet (ou l'appli sur téléphone) qui revient au premier plan se met
  // à jour tout de suite : plus besoin de F5 (#32). Le focus de la fenêtre et
  // le retour de l'onglet arrivent souvent ensemble : un seul appel suffit.
  const lastPull = useRef(0)
  useEffect(() => {
    const catchUp = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastPull.current < 2000) return
      lastPull.current = Date.now()
      void pullNow()
    }
    window.addEventListener('focus', catchUp)
    document.addEventListener('visibilitychange', catchUp)
    return () => {
      window.removeEventListener('focus', catchUp)
      document.removeEventListener('visibilitychange', catchUp)
    }
  }, [pullNow])

  // Onglet ouvert et visible, mais rien ne bouge ici : on regarde quand même
  // toutes les minutes si un autre appareil a écrit. Pas pendant qu'un envoi
  // attend (la fusion se fera à l'envoi).
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      if (JSON.stringify(libRef.current) !== lastSent.current) return
      lastPull.current = Date.now()
      void pullNow()
    }, 60000)
    return () => clearInterval(id)
  }, [pullNow])

  // Serveur injoignable ? On réessaie toutes les 30 secondes.
  useEffect(() => {
    if (status !== 'offline') return
    const id = setInterval(() => void pullNow(), 30000)
    return () => clearInterval(id)
  }, [status, pullNow])

  // Envoie tout de suite ce qui n'est pas encore sur le serveur (avant de se
  // déconnecter, par exemple). Renvoie true si tout y est.
  const pushNow = useCallback(async (): Promise<boolean> => {
    const lib = libRef.current
    const json = JSON.stringify(lib)
    if (json === lastSent.current) return true
    try {
      const r = await push(lib, revision.current)
      if (!r.ok) return false // conflit : la fusion se fera au prochain passage
      markSynced(r.revision, json)
      return JSON.stringify(libRef.current) === json
    } catch {
      return false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { status, syncedAt, pullNow, pushNow }
}
