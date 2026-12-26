// Retrouver l'accès à son compte.
//
// 1. Par e-mail : si l'admin a réglé l'envoi d'e-mails (SMTP) et que le
//    compte a une adresse, « Mot de passe oublié ? » envoie un lien valable
//    une heure.
// 2. Sans e-mail : l'admin réinitialise le compte (Administration), et si
//    c'est l'admin lui-même qui a oublié, la commande de secours
//    « lookout-reset » (voir reset.ts) donne un mot de passe provisoire.

import { createHash, randomBytes } from 'node:crypto'
import type { Express, Request, Response } from 'express'
import nodemailer from 'nodemailer'
import { getDb, getSetting, setSetting, userByLogin, type User } from './db.js'
import { MIN_PASSWORD, destroyUserSessions, hashPassword, isBlocked, recordFailure, requireAdmin } from './auth.js'

const HOUR = 60 * 60 * 1000
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
// La longueur d'abord, et une seule façon de découper le domaine : la réponse est immédiate.
export const validEmail = (s: string) => s.length <= 200 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s)

// ---------- Réglages d'envoi d'e-mails ----------

export type MailSettings = { host: string; port: number; secure: boolean; user: string; pass: string; from: string; publicUrl: string }

export function mailSettings(): MailSettings {
  return {
    host: getSetting('smtp_host', ''),
    port: Number(getSetting('smtp_port', '587')) || 587,
    secure: getSetting('smtp_secure', '0') === '1',
    user: getSetting('smtp_user', ''),
    pass: getSetting('smtp_pass', ''),
    from: getSetting('smtp_from', ''),
    publicUrl: getSetting('public_url', ''),
  }
}

// L'envoi marche dès qu'on a un serveur, un expéditeur et l'adresse du site.
export const mailEnabled = () => {
  const m = mailSettings()
  return Boolean(m.host && m.from && m.publicUrl)
}

// Ce que l'admin voit (jamais le mot de passe SMTP lui-même).
export const publicMailSettings = () => {
  const { pass, ...rest } = mailSettings()
  return { ...rest, passSet: Boolean(pass), enabled: mailEnabled() }
}

export function saveMailSettings(body: Record<string, unknown>) {
  const s = (k: string) => (typeof body[k] === 'string' ? (body[k] as string).trim().slice(0, 300) : undefined)
  const set = (key: string, v: string | undefined) => v !== undefined && setSetting(key, v)
  set('smtp_host', s('host'))
  if (body.port !== undefined) setSetting('smtp_port', String(Number(body.port) || 587))
  if (body.secure !== undefined) setSetting('smtp_secure', body.secure ? '1' : '0')
  set('smtp_user', s('user'))
  if (typeof body.pass === 'string' && body.pass) setSetting('smtp_pass', body.pass) // vide = on garde l'ancien
  set('smtp_from', s('from'))
  const url = s('publicUrl')
  if (url !== undefined) setSetting('public_url', url.replace(/\/+$/, ''))
}

async function sendMail(to: string, subject: string, text: string) {
  const m = mailSettings()
  const transport = nodemailer.createTransport({
    host: m.host,
    port: m.port,
    secure: m.secure,
    auth: m.user ? { user: m.user, pass: m.pass } : undefined,
  })
  await transport.sendMail({ from: m.from, to, subject, text })
}

// ---------- Les textes des e-mails ----------

const MAILS = {
  fr: {
    subject: 'Lookout : nouveau mot de passe',
    body: (name: string, link: string) =>
      `Bonjour ${name},\n\nQuelqu'un (sans doute toi) a demandé un nouveau mot de passe pour ton compte Lookout.\n\nPour en choisir un, ouvre ce lien (valable une heure) :\n${link}\n\nSi ce n'est pas toi, ignore cet e-mail : ton mot de passe ne change pas.\n`,
    testSubject: 'Lookout : e-mail de test',
    testBody: "L'envoi d'e-mails de Lookout fonctionne.\n",
  },
  en: {
    subject: 'Lookout: new password',
    body: (name: string, link: string) =>
      `Hello ${name},\n\nSomeone (probably you) asked for a new password for your Lookout account.\n\nTo choose one, open this link (valid for one hour):\n${link}\n\nIf it was not you, ignore this email: your password does not change.\n`,
    testSubject: 'Lookout: test email',
    testBody: 'Email sending from Lookout works.\n',
  },
}
const mailText = (lang: string) => (lang === 'en' ? MAILS.en : MAILS.fr)

// ---------- Les routes ----------

export function registerRecovery(app: Express) {
  const bad = (res: Response, error: string, status = 400) => res.status(status).json({ error })

  // Demande de lien. On répond toujours « ok » : impossible de savoir
  // de l'extérieur si un identifiant ou une adresse existe.
  app.post('/api/forgot', async (req: Request, res: Response) => {
    if (!mailEnabled()) return bad(res, 'mail_off', 409)
    const who = typeof req.body?.login === 'string' ? req.body.login.trim().toLowerCase().slice(0, 200) : ''
    const keys = ['forgot-ip:' + req.ip, 'forgot:' + who]
    if (isBlocked(keys)) return res.status(429).json({ error: 'too_many_tries' })
    recordFailure(keys) // compte les demandes : 5 au plus par quart d'heure
    const user = (userByLogin(who) ??
      getDb().prepare("SELECT * FROM users WHERE lower(email) = ? AND email != ''").get(who)) as User | undefined
    if (user?.email) {
      const token = randomBytes(32).toString('base64url')
      getDb().prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id)
      getDb().prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), user.id, Date.now() + HOUR)
      const text = mailText(user.lang)
      // On n'attend pas l'envoi : la réponse part tout de suite, que le
      // compte existe ou non (sinon la durée de réponse le trahirait).
      sendMail(user.email, text.subject, text.body(user.name, `${mailSettings().publicUrl}/?reset=${token}`)).catch((e) =>
        console.error('E-mail non envoyé :', (e as Error).message),
      )
    }
    res.json({ ok: true })
  })

  // Le lien est-il encore bon ? (pour afficher le bon écran)
  app.get('/api/reset-password', (req, res) => {
    const row = findReset(String(req.query.token ?? ''))
    res.json({ valid: Boolean(row) })
  })

  // Choisir le nouveau mot de passe avec le lien reçu.
  app.post('/api/reset-password', async (req, res) => {
    const { token, password } = req.body ?? {}
    const row = findReset(String(token ?? ''))
    if (!row) return bad(res, 'bad_token', 400)
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) return bad(res, 'short_password')
    getDb().prepare('UPDATE users SET pass_hash = ?, must_change = 0 WHERE id = ?').run(await hashPassword(password), row.user_id)
    getDb().prepare('DELETE FROM password_resets WHERE user_id = ?').run(row.user_id)
    destroyUserSessions(row.user_id) // les autres appareils sont déconnectés
    res.json({ ok: true })
  })

  // L'admin règle l'envoi d'e-mails et peut faire un essai.
  app.get('/api/admin/mail', requireAdmin, (_req, res) => res.json(publicMailSettings()))
  app.patch('/api/admin/mail', requireAdmin, (req, res) => {
    saveMailSettings(req.body ?? {})
    res.json(publicMailSettings())
  })
  app.post('/api/admin/mail/test', requireAdmin, async (req, res) => {
    const u = req.user!
    if (!mailEnabled()) return bad(res, 'mail_off', 409)
    if (!u.email) return bad(res, 'no_email', 409)
    try {
      const text = mailText(u.lang)
      await sendMail(u.email, text.testSubject, text.testBody)
      res.json({ ok: true, to: u.email })
    } catch (e) {
      res.status(502).json({ error: 'send_failed', detail: (e as Error).message.slice(0, 300) })
    }
  })
}

function findReset(token: string) {
  if (!token) return undefined
  const row = getDb().prepare('SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?').get(sha256(token)) as
    | { user_id: number; expires_at: number }
    | undefined
  return row && row.expires_at > Date.now() ? row : undefined
}
