// Historique des versions des chapitres.
// Elles sont gardées sur le serveur. IndexedDB (une petite base de données
// du navigateur) sert seulement de réserve quand le serveur ne répond pas.

import { api } from './api'

export type Version = {
  id?: number
  chapterId: string
  content: string
  words: number
  source: 'auto' | 'Ctrl+S' | 'avant restauration' | 'avant remplacement' | 'avant renommage' | 'pendant un verrou'
  createdAt: number
}

// Une base par compte : sur un ordinateur partagé, les versions en attente
// de l'un ne partent jamais sur le compte de l'autre. Les anciennes versions
// de l'appli utilisaient une seule base, « lookout », pour tout le monde.
export const LEGACY_DB = 'lookout'
let dbName = LEGACY_DB
export function setVersionsUser(userId: number) {
  dbName = `${LEGACY_DB}:${userId}`
}
const STORE = 'versions'
const MAX_PER_CHAPTER = 30 // au-delà, on efface les plus anciennes

// Ouvre la base (une seule connexion par base, gardée ouverte).
// Le numéro de version sert à la faire évoluer :
// 1 = versions des chapitres, 2 = ajout de tes fichiers audio.
const connections = new Map<string, Promise<IDBDatabase>>()
export function openDb(name = dbName): Promise<IDBDatabase> {
  let conn = connections.get(name)
  if (!conn) {
    conn = openFresh(name)
    conn.catch(() => connections.delete(name)) // on réessaiera la prochaine fois
    connections.set(name, conn)
  }
  return conn
}
function openFresh(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 2)
    // Appelé quand la base est créée ou passe à une version plus récente
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
        store.createIndex('byChapter', 'chapterId')
      }
      if (!db.objectStoreNames.contains('sounds')) db.createObjectStore('sounds', { keyPath: 'id' })
    }
    req.onsuccess = () => {
      const db = req.result
      // Un autre onglet veut mettre la base à niveau : on la lui laisse.
      db.onversionchange = () => {
        db.close()
        connections.delete(name)
      }
      resolve(db)
    }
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

async function localVersions(chapterId?: string, name = dbName): Promise<Version[]> {
  try {
    const db = await openDb(name)
    const store = db.transaction(STORE).objectStore(STORE)
    const all = (await done(chapterId ? store.index('byChapter').getAll(chapterId) : store.getAll())) as Version[]
    return all
  } catch {
    return [] // IndexedDB indisponible (navigation privée, par exemple)
  }
}

async function deleteLocal(id: number, name = dbName) {
  const db = await openDb(name)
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
    void flushLocalVersions() // le serveur répond : on envoie ce qui attendait (base du compte)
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
// « myChapters » : les chapitres du compte connecté. Dans l'ancienne base
// commune, on ne prend que les versions de ces chapitres-là : celles d'un
// autre compte restent où elles sont.
let flushing = false
export async function flushLocalVersions(myChapters?: Set<string>): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    await flushFrom(dbName)
    if (myChapters && dbName !== LEGACY_DB) await flushFrom(LEGACY_DB, (v) => myChapters.has(v.chapterId))
  } catch {
    /* on réessaiera plus tard */
  } finally {
    flushing = false
  }
}

async function flushFrom(name: string, keep: (v: Version) => boolean = () => true) {
  for (const v of (await localVersions(undefined, name)).filter(keep).sort((a, b) => a.createdAt - b.createdAt)) {
    const { id, ...rest } = v
    await send(rest)
    if (id !== undefined) await deleteLocal(id, name)
  }
}
