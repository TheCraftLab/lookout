// Historique des versions, rangé dans IndexedDB.
// IndexedDB est une petite base de données du navigateur. Elle accepte
// beaucoup plus de données que localStorage : parfait pour des copies
// complètes de chapitres.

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

export async function listVersions(chapterId: string): Promise<Version[]> {
  try {
    const db = await openDb()
    const all = await done(db.transaction(STORE).objectStore(STORE).index('byChapter').getAll(chapterId))
    return (all as Version[]).sort((a, b) => b.createdAt - a.createdAt) // la plus récente en haut
  } catch {
    return [] // IndexedDB indisponible (navigation privée, par exemple)
  }
}

export async function addVersion(v: Omit<Version, 'id' | 'createdAt'>): Promise<void> {
  try {
    const existing = await listVersions(v.chapterId)
    if (existing[0]?.content === v.content) return // rien n'a changé depuis la dernière
    const db = await openDb()
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE)
    await done(store.add({ ...v, createdAt: Date.now() }))
    // Ménage : on garde les 30 plus récentes
    const tooOld = existing.slice(MAX_PER_CHAPTER - 1)
    if (tooOld.length) {
      const s = db.transaction(STORE, 'readwrite').objectStore(STORE)
      for (const old of tooOld) if (old.id !== undefined) s.delete(old.id)
    }
  } catch {
    // Pas grave : la sauvegarde principale reste dans localStorage.
  }
}
