// Les commentaires d'un projet (#21), relus toutes les 30 s et quand on revient sur l'onglet.

import { useCallback, useEffect, useState } from 'react'
import { listComments, type Comment } from '../lib/comments'

export function useComments(target: { ownerId: number; projectId: string } | null) {
  const [comments, setComments] = useState<Comment[]>([])
  const ownerId = target?.ownerId
  const projectId = target?.projectId
  const reload = useCallback(async () => {
    if (ownerId === undefined || !projectId) return setComments([])
    try {
      setComments(await listComments(ownerId, projectId))
    } catch {
      /* hors ligne ou plus partagé : on garde ce qu'on a */
    }
  }, [ownerId, projectId])
  useEffect(() => {
    void reload()
    const id = setInterval(() => document.visibilityState === 'visible' && void reload(), 30_000)
    const onVis = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [reload])
  return { comments, reload }
}
