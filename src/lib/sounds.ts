// Tes fichiers audio (MP3, OGG, WAV...) pour le fond sonore.
// Ils sont gardés sur le serveur, donc sur tous tes appareils.
// Ceux qui étaient encore dans ce navigateur (avant la 1.1) y sont envoyés
// une fois, puis effacés d'ici.

import { ApiError, OfflineError, api } from './api'
import { LEGACY_DB, done, openDb } from './versions'

export type SoundFile = { id: string; name: string; addedAt: number; size?: number }
type LocalSound = SoundFile & { blob: Blob }

export async function listSounds(): Promise<SoundFile[]> {
  try {
    return (await api<{ sounds: SoundFile[] }>('/api/sounds')).sounds
  } catch {
    return []
  }
}

// Le fichier lui-même, pour le jouer.
export async function getSound(id: string): Promise<{ name: string; blob: Blob } | undefined> {
  const meta = (await listSounds()).find((s) => s.id === id)
  if (!meta) return undefined
  const res = await fetch(`/api/sounds/${encodeURIComponent(id)}`)
  return res.ok ? { name: meta.name, blob: await res.blob() } : undefined
}

// Envoie un fichier. Erreurs possibles : 'too_big' (fichier trop lourd),
// 'too_many_sounds' (place du compte pleine), 'offline'.
export async function addSound(file: Blob & { name?: string }, id = Math.random().toString(36).slice(2, 10)): Promise<SoundFile> {
  const name = (file.name ?? 'son').replace(/\.[a-z0-9]+$/i, '') // le nom sans l'extension
  let res: Response
  try {
    res = await fetch(`/api/sounds?id=${id}&name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'audio/mpeg' },
      body: file,
    })
  } catch {
    throw new OfflineError()
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 413 && !data.error) throw new ApiError(413, 'too_big', data)
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'error', data)
  return data.sound as SoundFile
}

export async function removeSound(id: string): Promise<void> {
  await api(`/api/sounds/${encodeURIComponent(id)}`, 'DELETE')
}

// Les sons gardés dans ce navigateur par une ancienne version : on les envoie.
export async function flushLocalSounds(): Promise<void> {
  try {
    const db = await openDb(LEGACY_DB) // seule l'ancienne base commune peut en contenir
    const local = (await done(db.transaction('sounds').objectStore('sounds').getAll())) as LocalSound[]
    for (const s of local) {
      await addSound(new File([s.blob], s.name, { type: s.blob.type }), s.id)
      await done(db.transaction('sounds', 'readwrite').objectStore('sounds').delete(s.id))
    }
  } catch {
    /* hors ligne ou fichier refusé : on réessaiera à la prochaine ouverture */
  }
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
