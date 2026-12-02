// Historique des versions des chapitres.
// Elles sont gardées sur le serveur. IndexedDB (une petite base de données
// du navigateur) sert seulement de réserve quand le serveur ne répond pas.

import { api } from './api'

export type Version = {
  id?: number
  chapterId: string
  content: string
  words: number
  source: 'auto' | 'Ctrl+S' | 'avant restauration' | 'avant remplacement' | 'avant renommage'
  createdAt: number
}

const DB_NAME = 'lookout'
const STORE = 'versions'
const MAX_PER_CHAPTER = 30 // au-delà, on efface les plus anciennes

// Ouvre la base. Le numéro de version sert à la faire évoluer :
// 1 = versions des chapitres, 2 = ajout de tes fichiers audio.
export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2)
    // Appelé quand la base est créée ou passe à une version plus récente
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
        store.createIndex('byChapter', 'chapterId')
      }
      if (!db.objectStoreNames.contains('sounds')) db.createObjectStore('sounds', { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// Transforme une requête IndexedDB (à base d'événements) en Promise,
// pour pouvoir écrire « await ».
export function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// ---------- Sur le serveur, avec une réserve locale ----------
// Les versions vont sur le serveur : tu les retrouves sur tous tes appareils.
// Si le serveur ne répond pas, la version attend dans le navigateur
// (IndexedDB) et part au prochain envoi réussi.

async function localVersions(chapterId?: string): Promise<Version[]> {
  try {
    const db = await openDb()
    const store = db.transaction(STORE).objectStore(STORE)
    const all = (await done(chapterId ? store.index('byChapter').getAll(chapterId) : store.getAll())) as Version[]
    return all
  } catch {
    return [] // IndexedDB indisponible (navigation privée, par exemple)
  }
}

async function deleteLocal(id: number) {
  const db = await openDb()
  await done(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id))
}

export async function listVersions(chapterId: string): Promise<Version[]> {
  const local = await localVersions(chapterId)
  let remote: Version[] = []
  try {
    remote = (await api<{ versions: Version[] }>(`/api/versions?chapter=${encodeURIComponent(chapterId)}`)).versions
  } catch {
    /* hors ligne : on montre au moins les versions gardées ici */
  }
  // Les versions locales ont un identifiant négatif dans la liste, pour ne
  // jamais se confondre avec celles du serveur.
  const pending = local.map((v) => ({ ...v, id: -(v.id ?? 0) }))
  return [...remote, ...pending].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_PER_CHAPTER)
}

async function send(v: Omit<Version, 'id'>) {
  await api('/api/versions', 'POST', v)
}

export async function addVersion(v: Omit<Version, 'id' | 'createdAt'>): Promise<void> {
  const version = { ...v, createdAt: Date.now() }
  try {
    await send(version)
    void flushLocalVersions() // le serveur répond : on envoie ce qui attendait
  } catch {
    try {
      const db = await openDb()
      await done(db.transaction(STORE, 'readwrite').objectStore(STORE).add(version))
    } catch {
      // Pas grave : le texte lui-même est enregistré par ailleurs.
    }
  }
}

// Envoie au serveur les versions restées dans ce navigateur
// (hors ligne, ou créées avant la 1.1), puis les efface d'ici.
let flushing = false
export async function flushLocalVersions(): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    for (const v of (await localVersions()).sort((a, b) => a.createdAt - b.createdAt)) {
      const { id, ...rest } = v
      await send(rest)
      if (id !== undefined) await deleteLocal(id)
    }
  } catch {
    /* on réessaiera plus tard */
  } finally {
    flushing = false
  }
}
