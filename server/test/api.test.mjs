// Tests de l'API du serveur. Lance-les avec : cd server && npm test
// Chaque lancement démarre un vrai serveur Lookout sur un port libre,
// avec un dossier de données vide, puis l'interroge comme le ferait l'appli.

import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

const PORT = 18000 + Math.floor(Math.random() * 1000)
const BASE = `http://127.0.0.1:${PORT}`
const dataDir = mkdtempSync(path.join(tmpdir(), 'lookout-test-'))
let server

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
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, STATIC_DIR: dataDir },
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
    assert.match(r.data.file, /^backups\/comptes\/camille-.*\.lookout$/)
    const file = JSON.parse(gunzipSync(readFileSync(path.join(dataDir, r.data.file))).toString('utf8'))
    assert.equal(file.library.projects[0].name, 'Roman')
  })
  test('fait une sauvegarde et la restaure', async () => {
    const made = await admin('/api/admin/backups', { method: 'POST' })
    assert.match(made.data.name, /^lookout-.*\.db$/)
    assert.equal((await admin('/api/admin/backups')).data.backups.length, 1)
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
