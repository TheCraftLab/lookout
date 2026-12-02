// Tes fichiers audio (MP3, OGG, WAV...), gardés dans IndexedDB.

import { done, openDb } from './versions'

export type SoundFile = { id: string; name: string; blob: Blob; addedAt: number }

export async function listSounds(): Promise<SoundFile[]> {
  try {
    const db = await openDb()
    const all = (await done(db.transaction('sounds').objectStore('sounds').getAll())) as SoundFile[]
    return all.sort((a, b) => a.addedAt - b.addedAt)
  } catch {
    return []
  }
}

export async function getSound(id: string): Promise<SoundFile | undefined> {
  const db = await openDb()
  return (await done(db.transaction('sounds').objectStore('sounds').get(id))) as SoundFile | undefined
}

export async function addSound(file: File): Promise<SoundFile> {
  const sound: SoundFile = {
    id: Math.random().toString(36).slice(2, 10),
    name: file.name.replace(/\.[a-z0-9]+$/i, ''), // le nom sans l'extension
    blob: file,
    addedAt: Date.now(),
  }
  const db = await openDb()
  await done(db.transaction('sounds', 'readwrite').objectStore('sounds').put(sound))
  return sound
}

export async function removeSound(id: string): Promise<void> {
  const db = await openDb()
  await done(db.transaction('sounds', 'readwrite').objectStore('sounds').delete(id))
}

// Transforme un lien YouTube (playlist ou vidéo) en adresse de lecteur intégré.
// Renvoie null si le lien n'est pas reconnu.
export function youtubeEmbed(url: string): string | null {
  try {
    const u = new URL(url.trim())
    if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return null
    const list = u.searchParams.get('list')
    const video = u.hostname.endsWith('youtu.be') ? u.pathname.slice(1) : u.searchParams.get('v')
    const params = 'autoplay=1&loop=1'
    if (list) return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}&${params}`
    if (video) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?${params}&playlist=${encodeURIComponent(video)}`
    return null
  } catch {
    return null
  }
}

// Vrai quand l'appli tourne dans claude.ai : là-bas, les lecteurs
// intégrés (iframes) sont bloqués, donc YouTube s'ouvre dans un onglet.
export function insideClaude(): boolean {
  return Boolean((window as unknown as { claude?: unknown }).claude)
}
