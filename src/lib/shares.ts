// Partage de projets entre comptes : les appels au serveur.

import { api } from './api'

export type ShareMode = 'read' | 'write'
export type MyShare = { projectId: string; targetId: number; mode: ShareMode; name: string; login: string }
export type SharedWithMe = { ownerId: number; projectId: string; mode: ShareMode; ownerName: string; name: string; chapters: number }
export type SharedProject = {
  mode: ShareMode | 'owner'
  ownerName: string
  project: { id: string; name: string; chapters: { id: string; title: string; content: string; updatedAt: number }[] }
  entries: { id: string; name: string; type: string; aliases: string[] }[]
}
export type DirectoryUser = { id: number; name: string; login: string }

export const myShares = async () => (await api<{ shares: MyShare[] }>('/api/shares')).shares
export const sharedWithMe = async () => (await api<{ shared: SharedWithMe[] }>('/api/shared')).shared
export const directory = async () => (await api<{ users: DirectoryUser[] }>('/api/users/directory')).users
export const share = (projectId: string, targetId: number, mode: ShareMode) => api('/api/shares', 'POST', { projectId, targetId, mode })
export const unshare = (projectId: string, targetId: number) => api(`/api/shares/${encodeURIComponent(projectId)}/${targetId}`, 'DELETE')
export const loadShared = (ownerId: number, projectId: string) => api<SharedProject>(`/api/shared/${ownerId}/${encodeURIComponent(projectId)}`)
export const saveSharedChapter = (ownerId: number, projectId: string, chapterId: string, content: string) =>
  api<{ ok: boolean; updatedAt: number }>(`/api/shared/${ownerId}/${encodeURIComponent(projectId)}/chapters/${encodeURIComponent(chapterId)}`, 'PUT', { content })

// Verrou d'un chapitre : { ok: true } si on l'a, sinon le nom de qui l'a.
export type LockTarget = { ownerId: number; projectId: string; chapterId: string; peek?: boolean }
export const takeLock = (l: LockTarget) => api<{ ok: boolean; holder?: string }>('/api/locks', 'POST', l)
export const releaseLock = (l: LockTarget) => api('/api/locks/release', 'POST', l)
