// L'état du serveur, pour l'admin (Administration > État du serveur),
// et la vérification des nouvelles versions (#29, #30).
//
// Chaque contrôle est vert (ok), orange (warn) ou rouge (bad), avec ce
// qu'il faut faire pour le régler. Rien n'est envoyé ailleurs, sauf la
// lecture de la dernière release sur GitHub, une fois par jour, qu'on peut couper.

import { statfsSync } from 'node:fs'
import type { Express, Request } from 'express'
import { DATA_DIR, getSetting, setSetting } from './db.js'
import { requireAdmin } from './auth.js'
import { mailEnabled } from './recovery.js'
import { offsiteSettings, type OffsiteStatus } from './offsite.js'
import { latestAutoBackup } from './backups.js'

export type Level = 'ok' | 'warn' | 'bad'
export type Check = { id: string; level: Level; info: Record<string, string | number | boolean | null> }

const HOUR = 3600_000
const DAY = 24 * HOUR

// ---------- Les contrôles ----------

const isLocalHost = (host: string) => /^(localhost|127(\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(host)

// HTTPS vu par le navigateur. Derrière Cloudflare puis un second proxy
// (Nginx Proxy Manager), le dernier saut est en HTTP : req.secure est faux
// alors que le visiteur est bien en HTTPS. On regarde donc aussi l'en-tête
// CF-Visitor de Cloudflare, et l'adresse de la page qui a fait la demande.
export function seenOverHttps(req: Request): boolean {
  if (req.secure) return true
  if (/"scheme"\s*:\s*"https"/.test(req.get('cf-visitor') ?? '')) return true
  return /^https:\/\//i.test(req.get('referer') ?? '')
}

export function httpsCheck(secure: boolean, host: string): Check {
  if (secure) return { id: 'https', level: 'ok', info: {} }
  // En local (sur la machine même), le HTTP simple n'est pas un problème.
  return { id: 'https', level: isLocalHost(host) ? 'warn' : 'bad', info: { local: isLocalHost(host) } }
}

export function backupCheck(last: { at: string } | null, now = Date.now()): Check {
  if (!last) return { id: 'backup', level: 'warn', info: { at: null } }
  const age = now - Date.parse(last.at)
  return { id: 'backup', level: age <= 26 * HOUR ? 'ok' : age <= 3 * DAY ? 'warn' : 'bad', info: { at: last.at } }
}

export function offsiteCheck(enabled: boolean, last: OffsiteStatus, now = Date.now()): Check {
  if (!enabled) return { id: 'offsite', level: 'warn', info: { enabled: false, at: null, ok: null } }
  if (!last) return { id: 'offsite', level: 'warn', info: { enabled: true, at: null, ok: null } }
  const level: Level = !last.ok ? 'bad' : now - Date.parse(last.at) <= 3 * DAY ? 'ok' : 'warn'
  return { id: 'offsite', level, info: { enabled: true, at: last.at, ok: last.ok, error: last.error || null } }
}

export const mailCheck = (enabled: boolean): Check => ({ id: 'mail', level: enabled ? 'ok' : 'warn', info: {} })

const GB = 1024 ** 3
export function diskCheck(free: number | null, total: number | null): Check {
  if (free === null || !total) return { id: 'disk', level: 'warn', info: { free: null, total: null } }
  const share = free / total
  const level: Level = free < 0.5 * GB ? 'bad' : free < 2 * GB || share < 0.1 ? 'warn' : 'ok'
  return { id: 'disk', level, info: { free, total } }
}

function diskSpace(): { free: number | null; total: number | null } {
  try {
    const s = statfsSync(DATA_DIR)
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize }
  } catch {
    return { free: null, total: null }
  }
}

// ---------- Nouvelle version (#30) ----------

const REPO = 'TheCraftLab/lookout'
// LOOKOUT_UPDATE_URL ne sert qu'aux tests (une fausse release).
const RELEASE_URL = process.env.LOOKOUT_UPDATE_URL || `https://api.github.com/repos/${REPO}/releases/latest`
const ENV_OFF = /^(0|false|off|no)$/i.test(process.env.LOOKOUT_UPDATE_CHECK ?? '')

export type UpdateInfo = { checkedAt: string; latest: string; notes: string; url: string; error: string } | null

// 1.10.0 > 1.9.3 ; « v1.4.0 » et « 1.4.0-beta » sont lus comme 1.4.0.
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => Number.parseInt(n, 10) || 0)
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

export function makeUpdater(version: string, channel: string) {
  // La bêta (:edge) et les aperçus suivent main, plus récents que la dernière
  // release : on ne leur propose pas de « mise à jour ». Sauf dans les tests.
  const followsMain = channel !== 'stable' && !process.env.LOOKOUT_UPDATE_URL
  const enabled = () => !ENV_OFF && !followsMain && getSetting('update_check', '1') === '1'
  const last = (): UpdateInfo => JSON.parse(getSetting('update_last', 'null'))

  async function check(): Promise<UpdateInfo> {
    let info: NonNullable<UpdateInfo>
    try {
      const res = await fetch(RELEASE_URL, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Lookout-update-check' },
        signal: AbortSignal.timeout(10_000),
      })
      if (!res.ok) throw new Error(`GitHub répond ${res.status}`)
      const r = (await res.json()) as { tag_name?: string; body?: string; html_url?: string }
      if (!r.tag_name) throw new Error('release sans numéro')
      info = { checkedAt: new Date().toISOString(), latest: r.tag_name.replace(/^v/i, ''), notes: (r.body ?? '').slice(0, 6000), url: r.html_url ?? '', error: '' }
    } catch (e) {
      // On garde la dernière version connue, avec l'erreur.
      info = { ...(last() ?? { latest: '', notes: '', url: '' }), checkedAt: new Date().toISOString(), error: (e as Error).message.slice(0, 200) }
    }
    setSetting('update_last', JSON.stringify(info))
    return info
  }

  // Ce que voit l'admin. « newer » : une version plus récente que celle installée.
  function state() {
    const l = last()
    const on = enabled()
    return {
      enabled: on,
      envOff: ENV_OFF,
      followsMain,
      current: version,
      checkedAt: l?.checkedAt ?? null,
      latest: l?.latest || null,
      newer: on && !!l?.latest && compareVersions(l.latest, version) > 0,
      notes: l?.notes ?? '',
      url: l?.url ?? '',
      error: l?.error ?? '',
    }
  }

  // Une fois par jour au plus. On regarde toutes les heures si c'est le moment.
  function schedule() {
    const tick = () => {
      if (!enabled()) return
      const l = last()
      if (!l || Date.now() - Date.parse(l.checkedAt) >= DAY) void check()
    }
    setTimeout(tick, 20_000).unref()
    setInterval(tick, HOUR).unref()
  }

  return { enabled, check, state, schedule }
}

// ---------- Les routes ----------

export function registerStatus(app: Express, meta: { version: string; commit: string; channel: string }) {
  const updater = makeUpdater(meta.version, meta.channel)
  updater.schedule()

  const checks = (req: Request): Check[] => {
    const o = offsiteSettings()
    const d = diskSpace()
    return [
      httpsCheck(seenOverHttps(req), req.get('host') ?? ''),
      backupCheck(latestAutoBackup()),
      offsiteCheck(o.enabled && !!o.url, JSON.parse(getSetting('webdav_last', 'null'))),
      mailCheck(mailEnabled()),
      diskCheck(d.free, d.total),
    ]
  }

  app.get('/api/admin/status', requireAdmin, (req, res) => {
    res.json({ checks: checks(req), version: meta.version, commit: meta.commit, channel: meta.channel, update: updater.state() })
  })

  app.get('/api/admin/update', requireAdmin, (_req, res) => res.json(updater.state()))

  app.post('/api/admin/update/check', requireAdmin, async (_req, res) => {
    if (!updater.enabled()) return res.status(409).json({ error: 'update_check_off' })
    await updater.check()
    res.json(updater.state())
  })

  app.patch('/api/admin/update', requireAdmin, (req, res) => {
    if (typeof req.body?.enabled === 'boolean') setSetting('update_check', req.body.enabled ? '1' : '0')
    res.json(updater.state())
  })
}
