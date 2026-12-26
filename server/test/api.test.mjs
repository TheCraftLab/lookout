// Tests de l'API du serveur. Lance-les avec : cd server && npm test
// Chaque lancement démarre un vrai serveur Lookout sur un port libre,
// avec un dossier de données vide, puis l'interroge comme le ferait l'appli.

import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { createServer as createHttp } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

const PORT = 18000 + Math.floor(Math.random() * 1000)
const BASE = `http://127.0.0.1:${PORT}`
const dataDir = mkdtempSync(path.join(tmpdir(), 'lookout-test-'))
let server
// Une fausse « dernière release » GitHub, pour tester l'alerte de nouvelle version sans Internet.
const FAKE_RELEASE = 'data:application/json,' + encodeURIComponent(JSON.stringify({ tag_name: 'v99.1.0', body: '### Nouveau\n- Une chose', html_url: 'https://example.org/r' }))

// Un « navigateur » minimal : il garde son cookie de session.
function client() {
  let cookie = ''
  return async (url, { method = 'GET', body, raw, getCookie } = {}) => {
    if (getCookie) return cookie
    const headers = { Origin: BASE, Cookie: cookie }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(BASE + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const data = raw ? Buffer.from(await res.arrayBuffer()) : await res.json().catch(() => null)
    return { status: res.status, data, headers: res.headers }
  }
}

const cookieOf = (c) => c('', { getCookie: true })

const library = (text) => ({
  version: 1,
  projects: [{ id: 'p1', name: 'Roman', chapters: [{ id: 'c1', title: 'Chapitre 1', content: text, updatedAt: 1, summary: '', status: 'brouillon', notes: [] }], universeId: 'u1', goal: { words: 0, deadline: '' }, history: {} }],
  universes: [{ id: 'u1', name: 'Univers', entries: [], updatedAt: 1 }],
  ideas: [],
  currentProjectId: 'p1',
  currentChapterId: 'c1',
  settings: {},
  stats: { day: '2026-01-01', written: 0 },
})

before(async () => {
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'dist/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, STATIC_DIR: dataDir, IMPORT_MAX_MB: '5', LOOKOUT_UPDATE_URL: FAKE_RELEASE },
    stdio: 'ignore',
  })
  // On attend que le serveur réponde.
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE + '/api/health')).ok) return
    } catch {
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Le serveur ne démarre pas')
})

after(() => {
  server?.kill()
  rmSync(dataDir, { recursive: true, force: true })
})

const admin = client()
const lea = client()
let leaId = 0
let leaPassword = ''

describe('premier lancement', () => {
  test('le serveur demande de créer le compte admin', async () => {
    const r = await admin('/api/health')
    assert.equal(r.data.needsSetup, true)
  })
  test('refuse un mot de passe trop court', async () => {
    const r = await admin('/api/setup', { method: 'POST', body: { name: 'Camille', login: 'camille', password: 'court', lang: 'fr' } })
    assert.equal(r.data.error, 'short_password')
  })
  test('crée le compte admin et connecte', async () => {
    const r = await admin('/api/setup', { method: 'POST', body: { name: 'Camille', login: 'camille', password: 'motdepasse123', lang: 'fr' } })
    assert.equal(r.status, 200)
    assert.equal(r.data.user.role, 'admin')
    assert.equal((await admin('/api/me')).data.user.login, 'camille')
  })
  test('un second « premier lancement » est refusé', async () => {
    const r = await client()('/api/setup', { method: 'POST', body: { name: 'Pirate', login: 'pirate', password: 'motdepasse123' } })
    assert.notEqual(r.status, 200)
  })
})

describe('comptes', () => {
  test("l'admin crée un compte avec un mot de passe provisoire", async () => {
    const r = await admin('/api/admin/users', { method: 'POST', body: { name: 'Léa', login: 'lea' } })
    assert.equal(r.status, 200)
    assert.match(r.data.tempPassword, /^\w{4}-\w{4}-\w{4}$/)
    leaId = r.data.user.id
    leaPassword = r.data.tempPassword
  })
  test('Léa se connecte et doit changer son mot de passe', async () => {
    const r = await lea('/api/login', { method: 'POST', body: { login: 'lea', password: leaPassword } })
    assert.equal(r.data.user.mustChange, true)
    const c = await lea('/api/me/password', { method: 'POST', body: { current: leaPassword, next: 'nouveaumotdepasse' } })
    assert.equal(c.status, 200)
  })
  test('un compte neuf ne reçoit pas la fenêtre « Nouveautés »', async () => {
    const version = (await lea('/api/health')).data.version
    assert.equal((await lea('/api/me')).data.user.seenVersion, version)
    const r = await lea('/api/me', { method: 'PATCH', body: { seenVersion: true } })
    assert.equal(r.data.user.seenVersion, version)
  })
  test("Léa n'a pas accès à l'administration", async () => {
    assert.equal((await lea('/api/admin/users')).status, 403)
  })
  test('mauvais mot de passe refusé', async () => {
    const r = await client()('/api/login', { method: 'POST', body: { login: 'camille', password: 'faux-mot-de-passe' } })
    assert.equal(r.data.error, 'bad_credentials')
  })
  test("on ne peut pas retirer le dernier admin", async () => {
    const me = (await admin('/api/me')).data.user
    const r = await admin(`/api/admin/users/${me.id}`, { method: 'PATCH', body: { role: 'author' } })
    assert.equal(r.data.error, 'last_admin')
  })
})

describe('textes', () => {
  test('enregistre puis relit les textes', async () => {
    const r = await admin('/api/library', { method: 'PUT', body: { baseRevision: 0, library: library('Elias monta au phare.') } })
    assert.equal(r.data.revision, 1)
    assert.equal((await admin('/api/library')).data.library.projects[0].chapters[0].content, 'Elias monta au phare.')
  })
  test('refuse une écriture faite sur une ancienne version (conflit)', async () => {
    const r = await admin('/api/library', { method: 'PUT', body: { baseRevision: 0, library: library('Écrit ailleurs') } })
    assert.equal(r.status, 409)
    assert.equal(r.data.revision, 1)
  })
  test("chaque compte ne voit que ses textes", async () => {
    assert.equal((await lea('/api/library')).data.library, null)
  })
  test('sans connexion, pas de textes', async () => {
    assert.equal((await client()('/api/library')).status, 401)
  })
  test('refuse une requête venue d’un autre site', async () => {
    const r = await fetch(BASE + '/api/logout', { method: 'POST', headers: { Origin: 'https://pirate.example' } })
    assert.equal(r.status, 403)
  })
})

// Un faux serveur d'e-mails (SMTP) : il garde les messages reçus.
const mails = []
const smtp = createServer((sock) => {
  sock.unref() // ne retient pas la fin des tests
  let data = false
  let buf = ''
  sock.write('220 faux-smtp\r\n')
  sock.on('data', (chunk) => {
    buf += chunk.toString()
    if (data) {
      const end = buf.indexOf('\r\n.\r\n')
      if (end < 0) return
      mails.push(buf.slice(0, end))
      buf = buf.slice(end + 5)
      data = false
      sock.write('250 ok\r\n')
    }
    let i
    while (!data && (i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i).toUpperCase()
      buf = buf.slice(i + 2)
      if (line.startsWith('EHLO') || line.startsWith('HELO')) sock.write('250 faux-smtp\r\n')
      else if (line.startsWith('DATA')) { data = true; sock.write('354 go\r\n') }
      else if (line.startsWith('QUIT')) { sock.write('221 bye\r\n'); sock.end() }
      else sock.write('250 ok\r\n')
    }
  })
})

describe('mot de passe oublié', () => {
  test('sans e-mail réglé, le lien est coupé', async () => {
    assert.equal((await client()('/api/health')).data.mailEnabled, false)
    assert.equal((await client()('/api/forgot', { method: 'POST', body: { login: 'camille' } })).status, 409)
  })
  test('lien par e-mail, puis nouveau mot de passe', async () => {
    await new Promise((r) => smtp.listen(0, '127.0.0.1', r))
    smtp.unref()
    const port = smtp.address().port
    const saved = await admin('/api/admin/mail', { method: 'PATCH', body: { host: '127.0.0.1', port, secure: false, from: 'lookout@test.fr', publicUrl: 'https://lookout.test' } })
    assert.equal(saved.data.enabled, true, JSON.stringify(saved.data))
    await lea('/api/me', { method: 'PATCH', body: { email: 'lea@test.fr' } })
    assert.equal((await client()('/api/health')).data.mailEnabled, true)
    // Même réponse pour un compte qui n'existe pas
    assert.equal((await client()('/api/forgot', { method: 'POST', body: { login: 'personne' } })).status, 200)
    assert.equal((await client()('/api/forgot', { method: 'POST', body: { login: 'lea@test.fr' } })).status, 200)
    // L'e-mail part après la réponse (pour ne rien trahir) : on l'attend un peu.
    for (let i = 0; i < 50 && !mails.some((m) => m.includes('lea@test.fr')); i++) await new Promise((r) => setTimeout(r, 50))
    const mail = mails.find((m) => m.includes('lea@test.fr'))
    const token = mail.replace(/=\r\n/g, '').replace(/=3D/g, '=').match(/reset=([\w-]+)/)[1]
    assert.equal((await client()(`/api/reset-password?token=${token}`)).data.valid, true)
    const r = await client()('/api/reset-password', { method: 'POST', body: { token, password: 'motdepasseoublie' } })
    assert.equal(r.status, 200)
    const again = await client()('/api/reset-password', { method: 'POST', body: { token, password: 'encoreunautre' } })
    assert.equal(again.data.error, 'bad_token')
    const login = await client()('/api/login', { method: 'POST', body: { login: 'lea', password: 'motdepasseoublie' } })
    assert.equal(login.status, 200)
    smtp.close()
  })
  test('commande de secours lookout-reset', async () => {
    const out = execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'dist/reset.js', 'lea'], { env: { ...process.env, DATA_DIR: dataDir } }).toString()
    const temp = out.match(/\w{4}-\w{4}-\w{4}/)[0]
    const r = await client()('/api/login', { method: 'POST', body: { login: 'lea', password: temp } })
    assert.equal(r.data.user.mustChange, true)
    await lea('/api/login', { method: 'POST', body: { login: 'lea', password: temp } })
    await lea('/api/me/password', { method: 'POST', body: { current: temp, next: 'nouveaumotdepasse' } })
  })
})

describe('versions et sons sur le serveur', () => {
  test('garde les versions d\'un chapitre, sans doublon', async () => {
    await admin('/api/versions', { method: 'POST', body: { chapterId: 'c1', content: 'Premier jet', words: 2, source: 'auto' } })
    const again = await admin('/api/versions', { method: 'POST', body: { chapterId: 'c1', content: 'Premier jet', words: 2, source: 'auto' } })
    assert.equal(again.data.added, false)
    await admin('/api/versions', { method: 'POST', body: { chapterId: 'c1', content: 'Deuxième jet', words: 2, source: 'Ctrl+S' } })
    const list = (await admin('/api/versions?chapter=c1')).data.versions
    assert.deepEqual(list.map((v) => v.content), ['Deuxième jet', 'Premier jet'])
  })
  test('ne garde que les 30 dernières', async () => {
    for (let i = 0; i < 35; i++) await admin('/api/versions', { method: 'POST', body: { chapterId: 'c9', content: 'v' + i, words: 1, source: 'auto' } })
    const list = (await admin('/api/versions?chapter=c9')).data.versions
    assert.equal(list.length, 30)
    assert.equal(list[0].content, 'v34')
  })
  test('chaque compte ne voit que ses versions', async () => {
    assert.equal((await lea('/api/versions?chapter=c1')).data.versions.length, 0)
  })
  test('envoie, relit et retire un fichier audio', async () => {
    const bytes = Buffer.from('ID3 faux mp3 pour le test')
    const up = await fetch(BASE + '/api/sounds?id=pluie&name=Pluie', { method: 'POST', headers: { Origin: BASE, Cookie: await cookieOf(admin), 'Content-Type': 'audio/mpeg' }, body: bytes })
    assert.equal(up.status, 200)
    const list = (await admin('/api/sounds')).data.sounds
    assert.equal(list[0].name, 'Pluie')
    const got = await admin('/api/sounds/pluie', { raw: true })
    assert.equal(got.data.toString(), bytes.toString())
    assert.equal((await lea('/api/sounds/pluie')).status, 404)
  })
  test('refuse un fichier qui n\'est pas du son', async () => {
    const up = await fetch(BASE + '/api/sounds?name=x', { method: 'POST', headers: { Origin: BASE, Cookie: await cookieOf(admin), 'Content-Type': 'text/html' }, body: '<script>' })
    assert.equal(up.status, 400)
  })
  test('les fichiers sont servis avec « nosniff »', async () => {
    const got = await admin('/api/sounds/pluie', { raw: true })
    assert.equal(got.headers.get('x-content-type-options'), 'nosniff')
  })
  test("l'import d'un compte applique les règles des sons", async () => {
    const file = {
      format: 'lookout-account',
      library: library('Importé'),
      sounds: [
        { id: 'piege', name: 'Piège', mime: 'text/html', data: Buffer.from('<script>alert(1)</script>').toString('base64') },
        { id: 'pluie2', name: 'Pluie 2', mime: 'audio/mpeg', data: Buffer.from('ID3 autre faux mp3').toString('base64') },
      ],
    }
    const r = await fetch(BASE + '/api/me/import', { method: 'POST', headers: { Origin: BASE, Cookie: await cookieOf(admin), 'Content-Type': 'application/octet-stream' }, body: JSON.stringify(file) })
    assert.equal(r.status, 200)
    const ids = (await admin('/api/sounds')).data.sounds.map((x) => x.id)
    assert.ok(ids.includes('pluie2'))
    assert.ok(!ids.includes('piege'))
  })
})

describe('copie des sauvegardes sur WebDAV', () => {
  test('chaque sauvegarde part sur le stockage WebDAV', async () => {
    const got = []
    const dav = createHttp((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        got.push({ method: req.method, url: req.url, auth: req.headers.authorization, size: Buffer.concat(chunks).length })
        res.statusCode = req.method === 'MKCOL' ? 405 : 201
        res.end()
      })
    })
    await new Promise((r) => dav.listen(0, '127.0.0.1', r))
    const url = `http://127.0.0.1:${dav.address().port}/Lookout`
    const bad = await admin('/api/admin/offsite', { method: 'PATCH', body: { url: 'ftp://nope' } })
    assert.equal(bad.data.error, 'bad_url')
    const saved = await admin('/api/admin/offsite', { method: 'PATCH', body: { url, user: 'moi', pass: 'secret', enabled: true } })
    assert.equal(saved.data.passSet, true)
    assert.equal(saved.data.pass, undefined) // le mot de passe ne repart jamais
    assert.equal((await admin('/api/admin/offsite/test', { method: 'POST', body: {} })).data.ok, true)
    const b = await admin('/api/admin/backups', { method: 'POST', body: {} })
    // L'envoi se fait juste après la sauvegarde : on attend un peu.
    for (let i = 0; i < 50 && !got.some((g) => g.url.includes(b.data.name)); i++) await new Promise((r) => setTimeout(r, 50))
    const put = got.find((g) => g.method === 'PUT' && g.url.includes(b.data.name))
    assert.ok(put, 'sauvegarde envoyée')
    assert.ok(put.size > 1000)
    assert.equal(put.auth, 'Basic ' + Buffer.from('moi:secret').toString('base64'))
    assert.equal((await admin('/api/admin/offsite')).data.last.ok, true)
    await admin('/api/admin/offsite', { method: 'PATCH', body: { enabled: false } })
    dav.close()
  })
})

describe('partage entre comptes', () => {
  let adminId = 0
  test("l'annuaire liste les autres comptes", async () => {
    adminId = (await admin('/api/me')).data.user.id
    const r = await admin('/api/users/directory')
    assert.deepEqual(r.data.users.map((u) => u.login), ['lea'])
  })
  test('on ne partage pas un projet qui n\'existe pas', async () => {
    const r = await admin('/api/shares', { method: 'POST', body: { projectId: 'inconnu', targetId: leaId, mode: 'read' } })
    assert.equal(r.status, 404)
  })
  test('en lecture seule, Léa lit mais ne peut pas écrire', async () => {
    assert.equal((await admin('/api/shares', { method: 'POST', body: { projectId: 'p1', targetId: leaId, mode: 'read' } })).status, 200)
    const list = await lea('/api/shared')
    assert.equal(list.data.shared[0].name, 'Roman')
    assert.equal(list.data.shared[0].ownerName, 'Camille')
    const p = await lea(`/api/shared/${adminId}/p1`)
    assert.equal(p.data.mode, 'read')
    assert.equal(p.data.project.chapters[0].id, 'c1')
    const w = await lea(`/api/shared/${adminId}/p1/chapters/c1`, { method: 'PUT', body: { content: 'Essai' } })
    assert.equal(w.status, 403)
  })
  test('en écriture, le texte de Léa arrive chez Camille', async () => {
    await admin('/api/shares', { method: 'POST', body: { projectId: 'p1', targetId: leaId, mode: 'write' } })
    const before = (await admin('/api/library')).data.revision
    const lock = await lea('/api/locks', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1' } })
    assert.equal(lock.data.ok, true)
    const w = await lea(`/api/shared/${adminId}/p1/chapters/c1`, { method: 'PUT', body: { content: 'Écrit par Léa' } })
    assert.equal(w.status, 200)
    const lib = (await admin('/api/library')).data
    assert.equal(lib.revision, before + 1)
    assert.equal(lib.library.projects[0].chapters[0].content, 'Écrit par Léa')
  })
  test('un chapitre ouvert par l\'un est verrouillé pour l\'autre', async () => {
    const r = await admin('/api/locks', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1' } })
    assert.equal(r.data.ok, false)
    assert.equal(r.data.holder, 'Léa')
    await lea('/api/locks/release', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1' } })
    assert.equal((await admin('/api/locks', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1' } })).data.ok, true)
    const w = await lea(`/api/shared/${adminId}/p1/chapters/c1`, { method: 'PUT', body: { content: 'Trop tard' } })
    assert.equal(w.status, 423)
    assert.equal(w.data.holder, 'Camille')
    await admin('/api/locks/release', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1' } })
  })
  test('#21 : Léa commente un passage, Camille répond et règle', async () => {
    await admin('/api/shares', { method: 'POST', body: { projectId: 'p1', targetId: leaId, mode: 'read' } }) // même en lecture seule
    const before = (await admin('/api/library')).data.revision
    const c = await lea(`/api/comments/${adminId}/p1`, { method: 'POST', body: { chapterId: 'c1', quote: 'Léa', pos: 9, text: 'Trop court ?' } })
    assert.equal(c.status, 200)
    assert.equal(c.data.comment.authorName, 'Léa')
    // Le texte de Camille n'a pas bougé : les commentaires sont à part.
    assert.equal((await admin('/api/library')).data.revision, before)
    const reply = await admin(`/api/comments/${adminId}/p1`, { method: 'POST', body: { parentId: c.data.comment.id, text: 'Je rallonge.' } })
    assert.equal(reply.data.comment.parentId, c.data.comment.id)
    assert.equal(reply.data.comment.chapterId, 'c1')
    assert.equal((await admin(`/api/comments/${adminId}/p1/${c.data.comment.id}`, { method: 'PATCH', body: { resolved: true } })).status, 200)
    const list = (await lea(`/api/comments/${adminId}/p1`)).data.comments
    assert.deepEqual(list.map((x) => [x.authorName, x.text, x.resolved]), [['Léa', 'Trop court ?', true], ['Camille', 'Je rallonge.', false]])
    // Léa ne peut pas supprimer la réponse de Camille ; Camille peut tout supprimer.
    assert.equal((await lea(`/api/comments/${adminId}/p1/${reply.data.comment.id}`, { method: 'DELETE' })).status, 403)
  })
  test('#21 : sans partage, ni lecture ni commentaire', async () => {
    const other = client()
    assert.equal((await other(`/api/comments/${adminId}/p1`)).status, 401)
    assert.equal((await lea(`/api/comments/${adminId}/autre`)).status, 404)
    assert.equal((await lea(`/api/comments/${adminId}/p1`, { method: 'POST', body: { chapterId: 'c1', quote: '', text: 'x' } })).data.error, 'bad_quote')
  })
  test('#21 : un projet supprimé n\'expose plus ses commentaires', async () => {
    const cur = (await admin('/api/library')).data
    const without = { ...cur.library, projects: cur.library.projects.filter((p) => p.id !== 'p1') }
    const r = await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision, library: without } })
    assert.equal(r.status, 200)
    assert.equal((await lea(`/api/comments/${adminId}/p1`)).status, 404)
    // On remet le projet pour la suite.
    const back = await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision + 1, library: cur.library } })
    assert.equal(back.status, 200)
    assert.equal((await lea(`/api/comments/${adminId}/p1`)).status, 200)
  })
  test('après l\'arrêt du partage, Léa ne voit plus rien', async () => {
    assert.equal((await admin('/api/shares')).data.shares[0].mode, 'read')
    await admin(`/api/shares/p1/${leaId}`, { method: 'DELETE' })
    assert.deepEqual((await lea('/api/shared')).data.shared, [])
    assert.equal((await lea(`/api/shared/${adminId}/p1`)).status, 404)
    assert.equal((await lea(`/api/comments/${adminId}/p1`)).status, 404)
  })
})

describe('verrous côté serveur (#17)', () => {
  let adminId = 0
  const lockOf = () => admin('/api/locks', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1', peek: true } })
  test('un collaborateur qui écrit prend le verrou, et sa version est datée après la précédente', async () => {
    adminId = (await admin('/api/me')).data.user.id
    // L'appareil de l'auteur avance d'un jour : son chapitre est daté dans le futur.
    const cur = (await admin('/api/library')).data
    const lib = structuredClone(cur.library)
    const future = Date.now() + 86_400_000
    lib.projects[0].chapters[0].updatedAt = future
    assert.equal((await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision, library: lib } })).status, 200)
    await admin('/api/shares', { method: 'POST', body: { projectId: 'p1', targetId: leaId, mode: 'write' } })
    // Léa écrit sans avoir demandé le verrou : le serveur le lui donne.
    const w = await lea(`/api/shared/${adminId}/p1/chapters/c1`, { method: 'PUT', body: { content: 'Léa sans verrou' } })
    assert.equal(w.status, 200)
    assert.ok(w.data.updatedAt > future)
    const l = await lockOf()
    assert.equal(l.data.ok, false)
    assert.equal(l.data.holder, 'Léa')
  })
  test("l'auteur ne peut pas écraser un chapitre que le collaborateur tient", async () => {
    const cur = (await admin('/api/library')).data
    const lib = structuredClone(cur.library)
    lib.projects[0].chapters[0].content = "Tapé par l'auteur avant de voir le verrou"
    lib.projects[0].chapters[0].updatedAt = Date.now() + 2 * 86_400_000
    const r = await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision, library: lib } })
    assert.equal(r.status, 409)
    const ch = r.data.library.projects[0].chapters[0]
    assert.equal(ch.content, 'Léa sans verrou')
    assert.ok(ch.updatedAt > lib.projects[0].chapters[0].updatedAt) // le texte de Léa gagnera la fusion
    assert.equal((await admin('/api/library')).data.library.projects[0].chapters[0].content, 'Léa sans verrou')
    // Les mots de l'auteur ne sont pas perdus : ils sont dans l'historique.
    const v = await admin('/api/versions?chapter=c1')
    assert.ok(v.data.versions.some((x) => x.source === 'pendant un verrou' && x.content.startsWith('Tapé par')))
  })
  test('supprimer un chapitre tenu par le collaborateur garde son texte dans l\'historique', async () => {
    const cur = (await admin('/api/library')).data
    const lib = structuredClone(cur.library)
    const extra = { ...lib.projects[0].chapters[0], id: 'c2', title: 'Chapitre 2', content: 'Brouillon', updatedAt: 5 }
    lib.projects[0].chapters.push(extra)
    assert.equal((await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision, library: lib } })).status, 200)
    await admin('/api/shares', { method: 'POST', body: { projectId: 'p1', targetId: leaId, mode: 'write' } })
    assert.equal((await lea(`/api/shared/${adminId}/p1/chapters/c2`, { method: 'PUT', body: { content: 'Dernier texte de Léa' } })).status, 200)
    const now = (await admin('/api/library')).data
    const del = structuredClone(now.library)
    del.projects[0].chapters = del.projects[0].chapters.filter((c) => c.id !== 'c2')
    assert.equal((await admin('/api/library', { method: 'PUT', body: { baseRevision: now.revision, library: del } })).status, 200)
    const v = await admin('/api/versions?chapter=c2')
    assert.ok(v.data.versions.some((x) => x.source === 'pendant un verrou' && x.content === 'Dernier texte de Léa'))
  })
  test("le reste de la bibliothèque s'enregistre toujours", async () => {
    const cur = (await admin('/api/library')).data
    const lib = structuredClone(cur.library)
    lib.projects[0].name = 'Roman (renommé)'
    assert.equal((await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision, library: lib } })).status, 200)
    lib.projects[0].name = 'Roman'
    await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision + 1, library: lib } })
    await lea('/api/locks/release', { method: 'POST', body: { ownerId: adminId, projectId: 'p1', chapterId: 'c1' } })
    await admin(`/api/shares/p1/${leaId}`, { method: 'DELETE' })
  })
})

describe('durcissement (#17)', () => {
  test('en-têtes de sécurité sur les réponses', async () => {
    const r = await fetch(BASE + '/api/health')
    assert.equal(r.headers.get('x-frame-options'), 'DENY')
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/)
    assert.match(r.headers.get('content-security-policy'), /youtube-nocookie/)
  })
  test("sans connexion, un envoi de plus de 1 Mo est refusé, en JSON", async () => {
    const big = 'x'.repeat(2 * 1024 * 1024)
    const r = await client()('/api/login', { method: 'POST', body: { login: 'camille', password: big } })
    assert.equal(r.status, 413)
    assert.equal(r.data.error, 'too_large')
    const l = await client()('/api/library', { method: 'PUT', body: { baseRevision: 0, library: { projects: [], big } } })
    assert.equal(l.status, 413)
  })
  test('connecté, un gros texte passe', async () => {
    const cur = (await admin('/api/library')).data
    const lib = structuredClone(cur.library)
    lib.projects[0].chapters[0].content = 'y'.repeat(3 * 1024 * 1024)
    const r = await admin('/api/library', { method: 'PUT', body: { baseRevision: cur.revision, library: lib } })
    assert.equal(r.status, 200)
  })
  test('du JSON illisible répond en JSON', async () => {
    const r = await fetch(BASE + '/api/login', { method: 'POST', headers: { Origin: BASE, 'Content-Type': 'application/json' }, body: '{pas du json' })
    assert.equal(r.status, 400)
    assert.equal((await r.json()).error, 'bad_request')
  })
  test("une « bombe » gzip à l'import est refusée sans faire tomber le serveur", async () => {
    const bomb = gzipSync(Buffer.alloc(20 * 1024 * 1024, 32)) // 20 Mo d'espaces, plafond de test à 5 Mo
    const r = await fetch(BASE + '/api/me/import', { method: 'POST', headers: { Origin: BASE, Cookie: await cookieOf(admin) }, body: bomb })
    assert.equal(r.status, 400)
    assert.equal((await r.json()).error, 'bad_file')
    assert.equal((await fetch(BASE + '/api/health')).status, 200)
  })
  test('avec un mot de passe provisoire, seul le changement de mot de passe est permis', async () => {
    const made = await admin('/api/admin/users', { method: 'POST', body: { name: 'Noé', login: 'noe' } })
    const noe = client()
    await noe('/api/login', { method: 'POST', body: { login: 'noe', password: made.data.tempPassword } })
    assert.equal((await noe('/api/me')).status, 200)
    const blocked = await noe('/api/library')
    assert.equal(blocked.status, 403)
    assert.equal(blocked.data.error, 'must_change_password')
    assert.equal((await noe('/api/me', { method: 'PATCH', body: { name: 'Pirate' } })).status, 403)
    await noe('/api/me/password', { method: 'POST', body: { current: made.data.tempPassword, next: 'unvraimotdepasse' } })
    assert.equal((await noe('/api/library')).status, 200)
    await admin(`/api/admin/users/${made.data.user.id}`, { method: 'DELETE' })
  })
  test('deux inscriptions simultanées au même identifiant : une seule passe, sans erreur 500', async () => {
    await admin('/api/admin/settings', { method: 'PATCH', body: { openRegistration: true } })
    const body = { name: 'Double', login: 'double', password: 'motdepasse123' }
    const rs = await Promise.all([client()('/api/register', { method: 'POST', body }), client()('/api/register', { method: 'POST', body })])
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409])
    assert.equal(rs.find((r) => r.status === 409).data.error, 'login_taken')
    await admin('/api/admin/settings', { method: 'PATCH', body: { openRegistration: false } })
    const id = rs.find((r) => r.status === 200).data.user.id
    await admin(`/api/admin/users/${id}`, { method: 'DELETE' })
  })
  test('une sauvegarde manuelle est marquée comme telle', async () => {
    const made = await admin('/api/admin/backups', { method: 'POST' })
    assert.match(made.data.name, /-manuelle/)
  })
})

describe('état du serveur et nouvelle version (#29, #30)', () => {
  test("l'admin voit les contrôles, Léa non", async () => {
    const r = await admin('/api/admin/status')
    assert.equal(r.status, 200)
    assert.deepEqual(r.data.checks.map((c) => c.id), ['https', 'backup', 'offsite', 'mail', 'disk'])
    const https = r.data.checks.find((c) => c.id === 'https')
    assert.equal(https.level, 'warn') // HTTP simple, mais sur la machine même
    assert.equal(typeof r.data.checks.find((c) => c.id === 'disk').info.free, 'number')
    assert.ok(r.data.version)
    assert.equal((await lea('/api/admin/status')).status, 403)
  })
  test('derrière un proxy HTTPS, le contrôle passe au vert', async () => {
    const r = await fetch(BASE + '/api/admin/status', { headers: { Cookie: await cookieOf(admin), 'X-Forwarded-Proto': 'https' } })
    assert.equal((await r.json()).checks.find((c) => c.id === 'https').level, 'ok')
  })
  test('derrière Cloudflare puis un second proxy en HTTP, le HTTPS est reconnu', async () => {
    const cookie = await cookieOf(admin)
    const viaCf = await fetch(BASE + '/api/admin/status', { headers: { Cookie: cookie, 'X-Forwarded-Proto': 'http', 'CF-Visitor': '{"scheme":"https"}' } })
    assert.equal((await viaCf.json()).checks.find((c) => c.id === 'https').level, 'ok')
    const fromPage = await fetch(BASE + '/api/admin/status', { headers: { Cookie: cookie, Referer: 'https://lookout.exemple.fr/' } })
    assert.equal((await fromPage.json()).checks.find((c) => c.id === 'https').level, 'ok')
  })
  test('une release plus récente est signalée, avec ses notes', async () => {
    const r = await admin('/api/admin/update/check', { method: 'POST' })
    assert.equal(r.status, 200)
    assert.equal(r.data.latest, '99.1.0')
    assert.equal(r.data.newer, true)
    assert.match(r.data.notes, /Une chose/)
  })
  test("coupée par l'admin, la vérification ne signale plus rien", async () => {
    const r = await admin('/api/admin/update', { method: 'PATCH', body: { enabled: false } })
    assert.equal(r.data.enabled, false)
    assert.equal(r.data.newer, false)
    assert.equal((await admin('/api/admin/update/check', { method: 'POST' })).status, 409)
    await admin('/api/admin/update', { method: 'PATCH', body: { enabled: true } })
  })
})

describe('export et sauvegardes', () => {
  test('exporte le compte en fichier .lookout', async () => {
    const r = await admin('/api/me/export', { raw: true })
    assert.match(r.headers.get('content-disposition'), /\.lookout"/)
    const file = JSON.parse(gunzipSync(r.data).toString('utf8'))
    assert.equal(file.format, 'lookout-account')
    assert.equal(file.library.projects[0].name, 'Roman')
    assert.ok(file.versions.some((v) => v.content === 'Deuxième jet'))
    assert.equal(file.sounds[0].name, 'Pluie')
  })
  test('copie de sécurité du compte avant une suppression', async () => {
    const r = await admin('/api/me/safety-copy', { method: 'POST', body: {} })
    assert.equal(r.status, 200)
    assert.match(r.data.file, /^backups\/comptes\/camille\/camille-.*\.lookout$/)
    const file = JSON.parse(gunzipSync(readFileSync(path.join(dataDir, r.data.file))).toString('utf8'))
    assert.equal(file.library.projects[0].name, 'Roman')
  })
  test('fait une sauvegarde et la restaure', async () => {
    const made = await admin('/api/admin/backups', { method: 'POST' })
    assert.match(made.data.name, /^lookout-.*\.db$/)
    assert.ok((await admin('/api/admin/backups')).data.backups.some((b) => b.name === made.data.name))
    const restored = await admin(`/api/admin/backups/${made.data.name}/restore`, { method: 'POST' })
    assert.equal(restored.data.ok, true)
    // L'admin reste connecté, et ses textes sont là.
    assert.equal((await admin('/api/library')).data.library.projects[0].name, 'Roman')
  })
  test('refuse un nom de sauvegarde piégé', async () => {
    const r = await admin('/api/admin/backups/..%2F..%2Fetc%2Fpasswd')
    assert.notEqual(r.status, 200)
  })
  test("l'admin supprime le compte de Léa", async () => {
    const r = await admin(`/api/admin/users/${leaId}`, { method: 'DELETE' })
    assert.equal(r.status, 200)
    assert.equal((await lea('/api/me')).status, 401)
  })
})

describe('essais en rafale et saisies très longues (1.4.1)', () => {
  // Une adresse IP à part, pour ne pas bloquer les autres tests.
  const login = (body) =>
    fetch(BASE + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'X-Forwarded-For': '203.0.113.7' },
      body: JSON.stringify(body),
    }).then((r) => r.status)

  test('les essais envoyés en même temps comptent tous', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => login({ login: 'personne', password: 'mauvais-' + i })))
    assert.equal(all.filter((s) => s === 401).length, 5)
    assert.equal(all.filter((s) => s === 429).length, 15)
  })
  test('une adresse e-mail très longue est refusée tout de suite', async () => {
    const start = Date.now()
    const r = await admin('/api/me', { method: 'PATCH', body: { email: '!@' + '!.'.repeat(100_000) + '@' } })
    assert.equal(r.data.error, 'bad_email')
    assert.ok(Date.now() - start < 2000)
  })
  test('les adresses courantes passent toujours', async () => {
    for (const email of ['a.b+c@mail.exemple.co.uk', 'x@y.fr', '']) assert.equal((await admin('/api/me', { method: 'PATCH', body: { email } })).status, 200)
    for (const email of ['a@b', 'a b@c.fr', 'a@b@c.fr', 'a@.fr', 'a@b.']) assert.equal((await admin('/api/me', { method: 'PATCH', body: { email } })).status, 400)
  })
})
