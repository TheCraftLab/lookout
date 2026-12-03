// Commentaires de relecteurs sur un projet partagé (#21) : les appels au serveur.

import { api } from './api'

export type Comment = {
  id: number
  chapterId: string
  authorId: number | null
  authorName: string
  parentId: number | null
  quote: string
  pos: number
  text: string
  resolved: boolean
  createdAt: number
}

const base = (ownerId: number, projectId: string) => `/api/comments/${ownerId}/${encodeURIComponent(projectId)}`

export const listComments = async (ownerId: number, projectId: string) => (await api<{ comments: Comment[] }>(base(ownerId, projectId))).comments
export const addComment = async (ownerId: number, projectId: string, c: { chapterId: string; quote: string; pos: number; text: string }) =>
  (await api<{ comment: Comment }>(base(ownerId, projectId), 'POST', c)).comment
export const replyComment = async (ownerId: number, projectId: string, parentId: number, text: string) =>
  (await api<{ comment: Comment }>(base(ownerId, projectId), 'POST', { parentId, text })).comment
export const resolveComment = (ownerId: number, projectId: string, id: number, resolved: boolean) => api(`${base(ownerId, projectId)}/${id}`, 'PATCH', { resolved })
export const deleteComment = (ownerId: number, projectId: string, id: number) => api(`${base(ownerId, projectId)}/${id}`, 'DELETE')

// Un fil : le commentaire de départ et ses réponses.
export type Thread = { root: Comment; replies: Comment[] }
export function threadsOf(comments: Comment[], chapterId: string): Thread[] {
  const roots = comments.filter((c) => c.parentId === null && c.chapterId === chapterId)
  return roots.map((root) => ({ root, replies: comments.filter((c) => c.parentId === root.id) }))
}

// Où est le passage cité (comme une note : par son texte, au plus près de sa position d'origine).
export function locateQuote(text: string, quote: string, pos: number): { start: number; end: number } | null {
  if (!quote) return null
  let best = -1
  for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) if (best < 0 || Math.abs(i - pos) < Math.abs(best - pos)) best = i
  return best < 0 ? null : { start: best, end: best + quote.length }
}
