// Copier les sauvegardes ailleurs, sur un stockage WebDAV
// (Nextcloud, kDrive, NAS Synology ou QNAP, Box...).
// Après chaque sauvegarde, le fichier est envoyé dans le dossier choisi.
// Si le Pi ou son disque lâche, une copie reste en sécurité ailleurs.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Express } from 'express'
import { getSetting, setSetting } from './db.js'
import { requireAdmin } from './auth.js'

export type Offsite = { enabled: boolean; url: string; user: string; pass: string }
export type OffsiteStatus = { at: string; ok: boolean; file: string; error: string } | null

export function offsiteSettings(): Offsite {
  return {
    enabled: getSetting('webdav_enabled', '0') === '1',
    url: getSetting('webdav_url', '').replace(/\/+$/, ''),
    user: getSetting('webdav_user', ''),
    pass: getSetting('webdav_pass', ''),
  }
}

const lastStatus = (): OffsiteStatus => JSON.parse(getSetting('webdav_last', 'null'))
const publicOffsite = () => {
  const { pass, ...rest } = offsiteSettings()
  return { ...rest, passSet: Boolean(pass), last: lastStatus() }
}

const authHeader = (o: Offsite): Record<string, string> =>
  o.user ? { Authorization: 'Basic ' + Buffer.from(`${o.user}:${o.pass}`).toString('base64') } : {}

// Envoie un fichier dans le dossier WebDAV. Crée le dossier s'il manque.
async function put(o: Offsite, name: string, body: Uint8Array) {
  const mk = await fetch(o.url + '/', { method: 'MKCOL', headers: authHeader(o) }).catch(() => null)
  // 201 = créé, 405 = existe déjà : les deux vont bien
  if (mk && ![201, 405, 301, 302].includes(mk.status) && mk.status >= 400 && mk.status !== 409) throw new Error(`MKCOL ${mk.status}`)
  const res = await fetch(`${o.url}/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { ...authHeader(o), 'Content-Type': 'application/octet-stream' },
    body: new Blob([new Uint8Array(body)]),
  })
  if (!res.ok) throw new Error(res.status === 401 ? 'identifiant ou mot de passe refusé (401)' : `le serveur répond ${res.status}`)
}

// Appelé après chaque sauvegarde. Ne bloque rien, garde le résultat.
export async function sendOffsite(file: string): Promise<OffsiteStatus> {
  const o = offsiteSettings()
  if (!o.enabled || !o.url) return null
  const name = path.basename(file)
  let status: NonNullable<OffsiteStatus>
  try {
    await put(o, name, readFileSync(file))
    status = { at: new Date().toISOString(), ok: true, file: name, error: '' }
  } catch (e) {
    status = { at: new Date().toISOString(), ok: false, file: name, error: (e as Error).message.slice(0, 200) }
    console.error('Copie WebDAV ratée :', status.error)
  }
  setSetting('webdav_last', JSON.stringify(status))
  return status
}

export function registerOffsite(app: Express, latestBackup: () => string | null) {
  app.get('/api/admin/offsite', requireAdmin, (_req, res) => res.json(publicOffsite()))

  app.patch('/api/admin/offsite', requireAdmin, (req, res) => {
    const b = req.body ?? {}
    if (typeof b.url === 'string') {
      const url = b.url.trim()
      if (url && !/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'bad_url' })
      setSetting('webdav_url', url.slice(0, 500))
    }
    if (typeof b.user === 'string') setSetting('webdav_user', b.user.trim().slice(0, 200))
    if (typeof b.pass === 'string' && b.pass) setSetting('webdav_pass', b.pass)
    if (b.enabled !== undefined) setSetting('webdav_enabled', b.enabled ? '1' : '0')
    res.json(publicOffsite())
  })

  // Essai : envoie un petit fichier texte, pour vérifier les réglages.
  app.post('/api/admin/offsite/test', requireAdmin, async (_req, res) => {
    const o = offsiteSettings()
    if (!o.url) return res.status(400).json({ error: 'bad_url' })
    try {
      await put(o, 'lookout-test.txt', new TextEncoder().encode(`Lookout : test d'envoi / upload test, ${new Date().toISOString()}\n`))
      res.json({ ok: true })
    } catch (e) {
      res.status(502).json({ error: 'offsite_failed', detail: (e as Error).message.slice(0, 200) })
    }
  })

  // Envoie tout de suite la sauvegarde la plus récente.
  app.post('/api/admin/offsite/send', requireAdmin, async (_req, res) => {
    const file = latestBackup()
    if (!file) return res.status(404).json({ error: 'no_backup' })
    res.json(await sendOffsite(file))
  })
}
