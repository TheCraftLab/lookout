// Le serveur de Lookout.
// Il sert l'appli, gère les comptes et garde les textes de chacun dans
// une base SQLite, avec une sauvegarde chaque nuit.
//
// Fichiers à lire ensuite : db.ts (la base), auth.ts (mots de passe et
// sessions), library.ts (les textes), backups.ts (les sauvegardes).

import express, { type NextFunction, type Request, type Response } from 'express'
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import path from 'node:path'
import { DATA_DIR, countUsers, getDb, getSetting, openDb, publicUser, setSetting, userById, userByLogin, type Role } from './db.js'
import {
  MIN_PASSWORD, checkPassword, clearFailures, createSession, currentUser, destroySession, destroyUserSessions, resumeDemo,
  hashPassword, isBlocked, recordFailure, requireAdmin, requireUser, tempPassword,
} from './auth.js'
import { EXPORT_FORMAT, countLibraryWords, extractLibrary, mergeImport, readLibrary, writeLibrary } from './library.js'
import * as media from './media.js'
import { mailEnabled, registerRecovery, validEmail } from './recovery.js'
import { registerOffsite } from './offsite.js'
import { registerStatus } from './status.js'
import { lockedChapters, registerShares } from './shares.js'
import { registerComments } from './comments.js'
import { CHANNEL, DEMO, setupDemo } from './demo.js'
import { backupPath, latestBackup, listBackups, makeBackup, restoreFrom, restoreFromUpload, saveAccountCopy, scheduleBackups } from './backups.js'

// ---------- Réglages (variables d'environnement) ----------
const PORT = Number(process.env.PORT ?? 8090)
const STATIC_DIR = process.env.STATIC_DIR ?? path.resolve('../dist')
const VERSION = process.env.LOOKOUT_VERSION || readVersion()
const COMMIT = (process.env.LOOKOUT_COMMIT ?? '').trim().slice(0, 7) // commit de l'image (vide hors Docker)
const LANGS = ['fr', 'en']

function readVersion(): string {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  } catch {
    return 'dev'
  }
}

openDb()
const app = express()
app.disable('x-powered-by')
// En-têtes de sécurité, sur toutes les réponses :
// - nosniff : le navigateur suit toujours le type annoncé (un « son » qui
//   contiendrait du HTML ne peut pas devenir une page) ;
// - pas d'affichage de Lookout dans le cadre d'un autre site (clics piégés) ;
// - CSP : la page ne charge que ses propres fichiers, plus le lecteur
//   YouTube du fond sonore. Les images des textes sont en data: ou blob:.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  'frame-src https://www.youtube-nocookie.com https://www.youtube.com',
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', CSP)
  next()
})
// Derrière un reverse proxy (Caddy, Nginx) sur le réseau local : on lui fait
// confiance pour savoir si la connexion est en HTTPS.
app.set('trust proxy', 'loopback, linklocal, uniquelocal')
// Lecture des envois JSON. Par défaut, 1 Mo suffit (connexion, réglages...).
// Les textes peuvent être bien plus gros (un roman entier, images comprises) :
// 50 Mo, mais seulement pour un compte connecté. Un visiteur anonyme ne
// peut donc pas envoyer de quoi encombrer le serveur.
const smallJson = express.json({ limit: '1mb' })
const bigJson = express.json({ limit: '50mb' })
const BIG_BODIES = /^\/api\/(library|versions|shared\/)/
app.use((req, res, next) => (BIG_BODIES.test(req.path) && currentUser(req) ? bigJson : smallJson)(req, res, next))

// Protection : une requête qui modifie quelque chose doit venir de la page
// elle-même, pas d'un autre site (on compare l'origine à l'adresse du serveur).
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next()
  const origin = req.get('origin')
  let host = ''
  try {
    host = origin ? new URL(origin).host : ''
  } catch {
    /* origine illisible */
  }
  if (origin && host !== req.get('host')) {
    res.status(403).json({ error: 'bad_origin' })
    return
  }
  next()
})

const bad = (res: Response, error: string, status = 400) => res.status(status).json({ error })
const cleanLogin = (s: unknown) => (typeof s === 'string' ? s.trim().toLowerCase() : '')
const validLogin = (s: string) => /^[a-z0-9._-]{2,32}$/.test(s)
const cleanName = (s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 60) : '')
const nowIso = () => new Date().toISOString()

// ---------- État de l'installation ----------

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'lookout',
    version: VERSION,
    needsSetup: countUsers() === 0,
    openRegistration: getSetting('open_registration', '0') === '1',
    defaultLang: getSetting('default_lang', 'fr'),
    mailEnabled: mailEnabled(),
    demo: DEMO,
    channel: CHANNEL, // stable, edge (bêta), preview (aperçu d'une PR) ou dev
    ...(DEMO && COMMIT ? { commit: COMMIT } : {}),
  })
})

registerRecovery(app)

// Premier lancement : le premier compte créé est l'admin.
app.post('/api/setup', async (req, res) => {
  if (countUsers() > 0) return bad(res, 'already_setup', 409)
  const { name, login, password, lang } = req.body ?? {}
  const id = await createUser(res, { name, login, password, role: 'admin', lang })
  if (!id) return
  if (LANGS.includes(lang)) setSetting('default_lang', lang)
  createSession(res, req, id, true)
  res.json({ user: publicUser(userById(id)!) })
})

// Inscription libre, seulement si l'admin l'a ouverte.
app.post('/api/register', async (req, res) => {
  if (getSetting('open_registration', '0') !== '1') return bad(res, 'registration_closed', 403)
  const { name, login, password } = req.body ?? {}
  const id = await createUser(res, { name, login, password, role: 'author', lang: getSetting('default_lang', 'fr') })
  if (!id) return
  createSession(res, req, id, true)
  res.json({ user: publicUser(userById(id)!) })
})

// Crée un compte. Renvoie son numéro, ou null après avoir répondu l'erreur.
async function createUser(
  res: Response,
  o: { name: unknown; login: unknown; password: unknown; role: Role; lang: unknown; mustChange?: boolean },
): Promise<number | null> {
  const login = cleanLogin(o.login)
  const name = cleanName(o.name) || login
  if (!validLogin(login)) {
    bad(res, 'bad_login')
    return null
  }
  if (typeof o.password !== 'string' || o.password.length < MIN_PASSWORD) {
    bad(res, 'short_password')
    return null
  }
  if (userByLogin(login)) {
    bad(res, 'login_taken', 409)
    return null
  }
  const lang = LANGS.includes(o.lang as string) ? (o.lang as string) : getSetting('default_lang', 'fr')
  const hash = await hashPassword(o.password)
  try {
    const r = getDb()
      // seen_version : un compte neuf n'a pas besoin de la fenêtre « Nouveautés ».
      .prepare('INSERT INTO users (name, login, pass_hash, role, lang, must_change, created_at, seen_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(name, login, hash, o.role, lang, o.mustChange ? 1 : 0, nowIso(), VERSION)
    return Number(r.lastInsertRowid)
  } catch (e) {
    // Deux inscriptions au même moment avec le même identifiant : la base
    // refuse la seconde. On répond comme si l'identifiant était déjà pris.
    if (/UNIQUE/i.test((e as Error).message)) {
      bad(res, 'login_taken', 409)
      return null
    }
    throw e
  }
}

// ---------- Connexion ----------

app.post('/api/login', async (req, res) => {
  const login = cleanLogin(req.body?.login)
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  const keys = ['login:' + login, 'ip:' + req.ip]
  const wait = isBlocked(keys)
  if (wait) {
    res.status(429).json({ error: 'too_many_tries', retryInMinutes: Math.ceil(wait / 60000) })
    return
  }
  // L'essai est compté avant de vérifier le mot de passe (plus bas, une
  // connexion réussie l'efface) : les essais envoyés ensemble comptent tous.
  recordFailure(keys)
  const user = userByLogin(login)
  // Même temps de réponse que le compte existe ou non.
  const ok = user ? await checkPassword(password, user.pass_hash) : (await hashPassword(password), false)
  if (!user || !ok) return bad(res, 'bad_credentials', 401)
  clearFailures(keys)
  createSession(res, req, user.id, req.body?.remember !== false)
  res.json({ user: publicUser(user) })
})

app.post('/api/logout', (req, res) => {
  destroySession(req, res)
  res.json({ ok: true })
})

// Mode démo : revenir au compte de la démo après s'être déconnecté.
app.post('/api/demo/resume', (_req, res) => {
  if (!DEMO) return res.status(404).json({ error: 'not_found' })
  resumeDemo(res)
  res.json({ ok: true })
})

// Mode démo : passer d'un compte à l'autre sans mot de passe, pour tester à
// plusieurs (partage, commentaires…). N'existe jamais en production.
app.get('/api/demo/accounts', requireUser, (_req, res) => {
  if (!DEMO) return res.status(404).json({ error: 'not_found' })
  const users = getDb().prepare('SELECT id, name, login, role FROM users ORDER BY name COLLATE NOCASE').all()
  res.json({ users })
})
app.post('/api/demo/switch', requireUser, (req, res) => {
  if (!DEMO) return res.status(404).json({ error: 'not_found' })
  const target = userById(Number(req.body?.userId))
  if (!target) return res.status(404).json({ error: 'not_found' })
  // Pas d'écran « choisis ton mot de passe » en passant d'un compte à l'autre.
  if (target.must_change) getDb().prepare('UPDATE users SET must_change = 0 WHERE id = ?').run(target.id)
  destroySession(req, res)
  createSession(res, req, target.id, true)
  resumeDemo(res)
  res.json({ user: publicUser(userById(target.id)!) })
})

// ---------- Mon compte ----------

app.get('/api/me', (req, res) => {
  const u = currentUser(req)
  if (!u) return bad(res, 'not_logged_in', 401)
  res.json({ user: publicUser(u) })
})

app.patch('/api/me', requireUser, (req, res) => {
  const u = req.user!
  const name = cleanName(req.body?.name) || u.name
  const lang = LANGS.includes(req.body?.lang) ? req.body.lang : u.lang
  let email = u.email
  if (typeof req.body?.email === 'string') {
    email = req.body.email.trim().toLowerCase()
    if (email && !validEmail(email)) return bad(res, 'bad_email')
  }
  const tourDone = typeof req.body?.tourDone === 'boolean' ? (req.body.tourDone ? 1 : 0) : u.tour_done
  const seenVersion = req.body?.seenVersion === true ? VERSION : u.seen_version // « j'ai vu les nouveautés »
  getDb()
    .prepare('UPDATE users SET name = ?, lang = ?, email = ?, tour_done = ?, seen_version = ? WHERE id = ?')
    .run(name, lang, email, tourDone, seenVersion, u.id)
  res.json({ user: publicUser(userById(u.id)!) })
})

app.post('/api/me/password', requireUser, async (req, res) => {
  const u = req.user!
  const { current, next } = req.body ?? {}
  if (!(await checkPassword(String(current ?? ''), u.pass_hash))) return bad(res, 'bad_credentials', 401)
  if (typeof next !== 'string' || next.length < MIN_PASSWORD) return bad(res, 'short_password')
  getDb().prepare('UPDATE users SET pass_hash = ?, must_change = 0 WHERE id = ?').run(await hashPassword(next), u.id)
  // On déconnecte les autres appareils, puis on reconnecte celui-ci.
  destroyUserSessions(u.id)
  createSession(res, req, u.id, true)
  res.json({ ok: true })
})

// Export : un fichier .lookout (JSON compressé) avec toute la bibliothèque.
// L'export contient aussi l'historique des versions et les fichiers audio.
const exportFile = (u: { id: number; name: string }) =>
  gzipSync(
    JSON.stringify({
      format: EXPORT_FORMAT, version: 1, exportedAt: nowIso(), app: VERSION, name: u.name,
      library: readLibrary(u.id).library, versions: media.allVersions(u.id), sounds: media.allSounds(u.id),
    }),
  )

app.get('/api/me/export', requireUser, (req, res) => {
  const u = req.user!
  res.setHeader('Content-Type', 'application/octet-stream')
  res.setHeader('Content-Disposition', `attachment; filename="lookout-${u.login}-${nowIso().slice(0, 10)}.lookout"`)
  res.send(exportFile(u))
})

// Copie de sécurité du compte, juste avant une suppression définitive.
// Elle va dans /data/backups/comptes/ et se réimporte comme un export.
app.post('/api/me/safety-copy', requireUser, (req, res) => {
  const u = req.user!
  res.json({ file: saveAccountCopy(u.login, exportFile(u)) })
})

// Import : ajoute les projets du fichier, sans rien effacer.
const IMPORT_MAX = Number(process.env.IMPORT_MAX_MB ?? 500) * 1024 * 1024 // une fois décompressé
app.post('/api/me/import', requireUser, express.raw({ type: () => true, limit: '500mb' }), (req, res) => {
  const u = req.user!
  const bytes = req.body as Buffer
  let data: unknown
  try {
    // Décompression plafonnée : un petit fichier piégé (« bombe » gzip) ne
    // peut pas gonfler au point de remplir la mémoire du serveur.
    const text = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes, { maxOutputLength: IMPORT_MAX }).toString('utf8') : bytes.toString('utf8')
    data = JSON.parse(text)
  } catch {
    return bad(res, 'bad_file')
  }
  const incoming = extractLibrary(data)
  if (!incoming) return bad(res, 'bad_file')
  const current = readLibrary(u.id)
  const { library, added } = mergeImport(current.library, incoming)
  const saved = writeLibrary(u.id, current.revision + 1, library)
  importMedia(u.id, data)
  res.json({ added, revision: saved.revision, savedAt: saved.savedAt, library: saved.library })
})

// ---------- Les textes ----------

app.get('/api/library', requireUser, (req, res) => {
  res.json(readLibrary(req.user!.id))
})

// On n'accepte l'envoi que si l'appli connaît la dernière révision.
// Sinon (409 = conflit), on lui renvoie la version du serveur pour qu'elle fusionne.
app.put('/api/library', requireUser, (req, res) => {
  const { baseRevision, library } = req.body ?? {}
  if (typeof baseRevision !== 'number' || !library || typeof library !== 'object' || !Array.isArray(library.projects)) return bad(res, 'bad_request')
  const current = readLibrary(req.user!.id)
  if (baseRevision !== current.revision) {
    res.status(409).json(current)
    return
  }
  // Un chapitre partagé qu'un collaborateur est en train d'écrire (il tient
  // son verrou) ne peut pas être changé par l'auteur. Si l'auteur a tapé
  // quelques mots juste avant de voir le verrou, son texte est rangé dans
  // l'historique des versions, et on répond « conflit » avec le texte du
  // collaborateur, marqué plus récent pour qu'il gagne la fusion.
  const blocked = lockedChanges(req.user!.id, current.library, library)
  if (blocked.length) {
    for (const c of blocked) media.addVersion(req.user!.id, { chapterId: c.id, content: c.content, words: countWords(c.content), source: 'pendant un verrou' })
    res.status(409).json(bumpChapters(current, blocked))
    return
  }
  for (const c of lockedDeletions(req.user!.id, current.library, library))
    media.addVersion(req.user!.id, { chapterId: c.id, content: c.content, words: countWords(c.content), source: 'pendant un verrou' })
  const saved = writeLibrary(req.user!.id, current.revision + 1, library)
  res.json({ revision: saved.revision, savedAt: saved.savedAt })
})

type LibChapter = { id: string; content: string; updatedAt: number }
type LibShape = { projects?: { id: string; chapters?: LibChapter[] }[] }
const countWords = (s: string) => (s.replace(/<[^<>]*>/g, ' ').match(/\S+/g) ?? []).length

// Les chapitres verrouillés par un collaborateur dont l'envoi change le texte.
function lockedChanges(ownerId: number, stored: unknown, incoming: unknown): (LibChapter & { projectId: string })[] {
  const locks = lockedChapters(ownerId)
  if (!locks.length) return []
  const before = stored as LibShape | null
  const after = incoming as LibShape
  const out: (LibChapter & { projectId: string })[] = []
  for (const l of locks) {
    const old = before?.projects?.find((p) => p.id === l.projectId)?.chapters?.find((c) => c.id === l.chapterId)
    const now = after.projects?.find((p) => p.id === l.projectId)?.chapters?.find((c) => c.id === l.chapterId)
    if (old && now && typeof now.content === 'string' && now.content !== old.content) out.push({ ...now, projectId: l.projectId })
  }
  return out
}

// Les chapitres tenus par un collaborateur que l'auteur supprime (seuls ou
// avec leur projet). On ne bloque pas la suppression (la fusion la
// rejouerait sans fin), mais on garde d'abord le dernier texte du
// collaborateur dans l'historique de l'auteur.
function lockedDeletions(ownerId: number, stored: unknown, incoming: unknown): LibChapter[] {
  const before = stored as LibShape | null
  const after = incoming as LibShape
  const out: LibChapter[] = []
  for (const l of lockedChapters(ownerId)) {
    const old = before?.projects?.find((p) => p.id === l.projectId)?.chapters?.find((c) => c.id === l.chapterId)
    const still = after.projects?.find((p) => p.id === l.projectId)?.chapters?.some((c) => c.id === l.chapterId)
    if (old && typeof old.content === 'string' && !still) out.push(old)
  }
  return out
}

// Copie de la version du serveur où ces chapitres sont datés juste après
// la version envoyée : à la fusion, c'est le texte du serveur qui gagne.
function bumpChapters<T extends { library: unknown }>(current: T, blocked: (LibChapter & { projectId: string })[]): T {
  const lib = structuredClone(current.library) as LibShape
  for (const b of blocked) {
    const c = lib.projects?.find((p) => p.id === b.projectId)?.chapters?.find((x) => x.id === b.id)
    if (c) c.updatedAt = Math.max(c.updatedAt || 0, b.updatedAt || 0) + 1
  }
  return { ...current, library: lib }
}

// ---------- Historique des versions ----------

const str = (x: unknown, max = 200) => (typeof x === 'string' ? x.slice(0, max) : '')

app.get('/api/versions', requireUser, (req, res) => {
  const chapter = str(req.query.chapter)
  if (!chapter) return bad(res, 'bad_request')
  res.json({ versions: media.listVersions(req.user!.id, chapter) })
})

app.post('/api/versions', requireUser, (req, res) => {
  const { chapterId, content, words, source, createdAt } = req.body ?? {}
  if (!str(chapterId) || typeof content !== 'string') return bad(res, 'bad_request')
  const added = media.addVersion(req.user!.id, {
    chapterId: str(chapterId), content, words: Number(words) || 0, source: str(source, 40) || 'auto',
    createdAt: typeof createdAt === 'number' ? createdAt : undefined,
  })
  res.json({ added })
})

// ---------- Fichiers audio du fond sonore ----------

app.get('/api/sounds', requireUser, (req, res) => {
  res.json({ sounds: media.listSounds(req.user!.id), maxFile: media.SOUND_MAX, maxTotal: media.SOUNDS_TOTAL_MAX })
})

app.get('/api/sounds/:id', requireUser, (req, res) => {
  const s = media.getSound(req.user!.id, req.params.id as string)
  if (!s) return bad(res, 'not_found', 404)
  res.setHeader('Content-Type', s.mime || 'application/octet-stream')
  res.setHeader('Cache-Control', 'private, max-age=86400')
  res.send(Buffer.from(s.data))
})

// Le fichier arrive tel quel ; son nom est dans l'adresse (?name=...).
app.post('/api/sounds', requireUser, express.raw({ type: () => true, limit: media.SOUND_MAX }), (req, res) => {
  const u = req.user!
  const data = req.body as Buffer
  const mime = String(req.get('content-type') ?? '')
  if (!Buffer.isBuffer(data) || !data.length || !mime.startsWith('audio/')) return bad(res, 'bad_file')
  if (media.soundsTotal(u.id) + data.length > media.SOUNDS_TOTAL_MAX) return bad(res, 'too_many_sounds', 413)
  const id = str(req.query.id, 20).replace(/[^a-z0-9]/gi, '') || Math.random().toString(36).slice(2, 10)
  media.addSound(u.id, { id, name: str(req.query.name, 120) || 'son', mime, data })
  res.json({ sound: media.listSounds(u.id).find((s) => s.id === id) })
})

app.delete('/api/sounds/:id', requireUser, (req, res) => {
  media.removeSound(req.user!.id, req.params.id as string)
  res.json({ ok: true })
})

// Ajoute les versions et les sons d'un export (sans doublons).
function importMedia(userId: number, data: unknown) {
  const d = data as { versions?: unknown; sounds?: unknown }
  if (Array.isArray(d.versions))
    for (const v of d.versions as Record<string, unknown>[])
      if (typeof v.content === 'string' && typeof v.chapterId === 'string')
        media.addVersion(userId, { chapterId: v.chapterId, content: v.content, words: Number(v.words) || 0, source: str(v.source, 40), createdAt: Number(v.createdAt) || undefined })
  if (Array.isArray(d.sounds)) {
    // Les mêmes règles qu'à l'envoi d'un son : un vrai fichier audio, pas
    // trop lourd, et la place du compte respectée. Les autres sont ignorés.
    const mine = new Set(media.listSounds(userId).map((s) => s.id))
    let total = media.soundsTotal(userId)
    for (const s of d.sounds as Record<string, unknown>[]) {
      if (typeof s.id !== 'string' || typeof s.data !== 'string' || mine.has(s.id)) continue
      const mime = str(s.mime, 60) || 'audio/mpeg'
      const data = Buffer.from(s.data, 'base64')
      if (!mime.startsWith('audio/') || !data.length || data.length > media.SOUND_MAX || total + data.length > media.SOUNDS_TOTAL_MAX) continue
      const id = s.id.slice(0, 20).replace(/[^a-z0-9]/gi, '')
      if (!id || mine.has(id)) continue
      media.addSound(userId, { id, name: str(s.name, 120), mime, data, addedAt: Number(s.addedAt) || undefined })
      mine.add(id)
      total += data.length
    }
  }
}

// ---------- Administration : comptes ----------

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const rows = getDb().prepare('SELECT id FROM users ORDER BY created_at').all() as { id: number }[]
  res.json({
    users: rows.map(({ id }) => ({ ...publicUser(userById(id)!), words: countLibraryWords(id) })),
    version: VERSION,
  })
})

// L'admin crée un compte avec un mot de passe provisoire, à changer à la première connexion.
app.post('/api/admin/users', requireAdmin, async (req, res) => {
  const password = tempPassword()
  const id = await createUser(res, {
    name: req.body?.name,
    login: req.body?.login,
    password,
    role: req.body?.role === 'admin' ? 'admin' : 'author',
    lang: req.body?.lang,
    mustChange: true,
  })
  if (!id) return
  res.json({ user: publicUser(userById(id)!), tempPassword: password })
})

app.post('/api/admin/users/:id/reset', requireAdmin, async (req, res) => {
  const u = userById(Number(req.params.id))
  if (!u) return bad(res, 'not_found', 404)
  const password = tempPassword()
  getDb().prepare('UPDATE users SET pass_hash = ?, must_change = 1 WHERE id = ?').run(await hashPassword(password), u.id)
  destroyUserSessions(u.id)
  res.json({ tempPassword: password })
})

const adminCount = () => (getDb().prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get() as { n: number }).n

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const u = userById(Number(req.params.id))
  if (!u) return bad(res, 'not_found', 404)
  const role: Role = req.body?.role === 'admin' ? 'admin' : 'author'
  if (u.role === 'admin' && role !== 'admin' && adminCount() <= 1) return bad(res, 'last_admin', 409)
  getDb().prepare('UPDATE users SET role = ? WHERE id = ?').run(role, u.id)
  res.json({ user: publicUser(userById(u.id)!) })
})

// Supprimer un compte efface aussi ses textes (les sauvegardes les gardent).
app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  const u = userById(Number(req.params.id))
  if (!u) return bad(res, 'not_found', 404)
  if (u.id === req.user!.id) return bad(res, 'cannot_delete_self', 409)
  getDb().prepare('DELETE FROM users WHERE id = ?').run(u.id)
  res.json({ ok: true })
})

const installSettings = () => ({ defaultLang: getSetting('default_lang', 'fr'), openRegistration: getSetting('open_registration', '0') === '1' })

app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  res.json(installSettings())
})

app.patch('/api/admin/settings', requireAdmin, (req, res) => {
  if (LANGS.includes(req.body?.defaultLang)) setSetting('default_lang', req.body.defaultLang)
  if (typeof req.body?.openRegistration === 'boolean') setSetting('open_registration', req.body.openRegistration ? '1' : '0')
  res.json(installSettings())
})

// ---------- Administration : sauvegardes ----------

app.get('/api/admin/backups', requireAdmin, (_req, res) => {
  res.json({ backups: listBackups() })
})

registerOffsite(app, latestBackup)
registerStatus(app, { version: VERSION, commit: COMMIT, channel: CHANNEL })
registerShares(app)
registerComments(app)

app.post('/api/admin/backups', requireAdmin, (_req, res) => {
  res.json({ name: makeBackup('manuelle') })
})

app.get('/api/admin/backups/:name', requireAdmin, (req, res) => {
  const file = backupPath(String(req.params.name))
  if (!file) return bad(res, 'not_found', 404)
  res.download(file)
})

app.post('/api/admin/backups/:name/restore', requireAdmin, (req, res) => {
  const file = backupPath(String(req.params.name))
  if (!file) return bad(res, 'not_found', 404)
  const safety = restoreFrom(file)
  stayLoggedIn(req, res)
  res.json({ ok: true, safety })
})

// Après une restauration, la base a changé : on reconnecte l'admin qui
// l'a lancée (s'il existe dans la sauvegarde), pour qu'il ne soit pas mis dehors.
function stayLoggedIn(req: Request, res: Response) {
  const again = userByLogin(req.user!.login)
  if (again) createSession(res, req, again.id, true)
}

app.post('/api/admin/restore-upload', requireAdmin, express.raw({ type: () => true, limit: '500mb' }), (req, res) => {
  const safety = restoreFromUpload(req.body as Buffer)
  if (!safety) return bad(res, 'bad_file')
  stayLoggedIn(req, res)
  res.json({ ok: true, safety })
})

// Une route d'API inconnue répond en JSON, pas avec la page de l'appli.
app.use('/api', (_req, res) => bad(res, 'not_found', 404))

// Une seule ligne par message dans les logs, quoi que contienne la requête.
const oneLine = (s: string) => s.replace(/\n|\r/g, '')

// Une erreur imprévue (ou un envoi trop gros, ou du JSON illisible) répond
// aussi en JSON, sans détail technique. Le détail reste dans les logs.
app.use((err: Error & { status?: number; type?: string }, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err)
  const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500
  if (status === 500) console.error('Erreur sur %s %s : %s', req.method, oneLine(req.path), oneLine(String(err.message)))
  const error = err.type === 'entity.too.large' ? 'too_large' : status === 500 ? 'server_error' : 'bad_request'
  res.status(status).json({ error })
})

// ---------- L'appli elle-même ----------
if (existsSync(STATIC_DIR)) {
  // Les fichiers de assets/ ont un nom qui change à chaque version : le
  // navigateur peut les garder longtemps. index.html, lui, est toujours relu.
  app.use(
    express.static(STATIC_DIR, {
      setHeaders: (res, file) => res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'),
    }),
  )
  app.get('/{*path}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(path.join(STATIC_DIR, 'index.html'))
  })
}

await setupDemo(VERSION)
scheduleBackups()
app.listen(PORT, () => {
  console.log(`Lookout ${VERSION} est prêt sur le port ${PORT} (données : ${DATA_DIR})`)
  if (countUsers() === 0) console.log('Aucun compte : ouvre l’appli pour créer le compte administrateur.')
})
