// Discuter avec le serveur de Lookout.
// Le navigateur envoie tout seul le cookie de session : pas de jeton à gérer ici.

import { noteServerDate } from './clock'

export type Role = 'admin' | 'author'
export type User = {
  id: number
  name: string
  login: string
  role: Role
  lang: 'fr' | 'en'
  mustChange: boolean
  createdAt: string
  lastSeen: string | null
  email: string
  tourDone: boolean
  seenVersion: string // dernière version dont on a vu les nouveautés
}
export type Health = { ok: boolean; version: string; needsSetup: boolean; openRegistration: boolean; defaultLang: 'fr' | 'en'; mailEnabled: boolean; demo?: boolean; commit?: string; channel?: string }

// Une erreur du serveur, avec son code (« bad_credentials », « login_taken »...).
export class ApiError extends Error {
  status: number
  code: string
  data: Record<string, unknown>
  constructor(status: number, code: string, data: Record<string, unknown>) {
    super(code)
    this.status = status
    this.code = code
    this.data = data
  }
}

// Le serveur ne répond pas du tout (réseau coupé, serveur arrêté).
export class OfflineError extends Error {}

export async function api<T = Record<string, unknown>>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response
  const sentAt = Date.now()
  try {
    res = await fetch(path, {
      method,
      cache: 'no-store',
      headers: body instanceof Blob ? { 'Content-Type': 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body instanceof Blob ? body : body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new OfflineError()
  }
  noteServerDate(res.headers.get('date'), sentAt)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error', data)
  return data as T
}
