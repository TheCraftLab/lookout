// Tests du mode démo (LOOKOUT_DEMO=1). Lance-les avec : cd server && npm test
// On vérifie qu'il connecte d'office en dev/edge, et qu'il est ignoré en stable.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

async function withServer(env, fn) {
  const port = 19000 + Math.floor(Math.random() * 1000)
  const base = `http://127.0.0.1:${port}`
  const dataDir = mkdtempSync(path.join(tmpdir(), 'lookout-demo-'))
  const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'dist/index.js'], {
    env: { ...process.env, NODE_ENV: '', ...env, PORT: String(port), DATA_DIR: dataDir, STATIC_DIR: dataDir },
    stdio: 'ignore',
  })
  try {
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(base + '/api/health')).ok) break
      } catch {
        /* pas encore prêt */
      }
      await new Promise((r) => setTimeout(r, 100))
    }
    await fn(base)
  } finally {
    server.kill()
    rmSync(dataDir, { recursive: true, force: true })
  }
}

test('mode démo : connecté d\'office en admin, sans cookie', () =>
  withServer({ LOOKOUT_DEMO: '1' }, async (base) => {
    const health = await (await fetch(base + '/api/health')).json()
    assert.equal(health.demo, true)
    assert.equal(health.needsSetup, false)
    const me = await fetch(base + '/api/me')
    assert.equal(me.status, 200)
    const { user } = await me.json()
    assert.equal(user.login, 'demo')
    assert.equal(user.role, 'admin')
    // Et les routes admin répondent.
    assert.equal((await fetch(base + '/api/admin/users')).status, 200)
  }))

test('sans LOOKOUT_DEMO : rien ne change', () =>
  withServer({}, async (base) => {
    const health = await (await fetch(base + '/api/health')).json()
    assert.equal(health.demo, false)
    assert.equal(health.channel, 'dev') // lancé depuis les sources
    assert.equal((await fetch(base + '/api/me')).status, 401)
  }))

test('image stable (production) : LOOKOUT_DEMO est ignoré', () =>
  withServer({ LOOKOUT_DEMO: '1', NODE_ENV: 'production' }, async (base) => {
    const health = await (await fetch(base + '/api/health')).json()
    assert.equal(health.demo, false)
    assert.equal(health.channel, 'stable') // jamais de fonctions en test en prod
    assert.equal(health.needsSetup, true)
    assert.equal((await fetch(base + '/api/me')).status, 401)
  }))

test('mode démo : si le compte de la démo n\'est plus admin (restauration), on en choisit un autre', () =>
  withServer({ LOOKOUT_DEMO: '1' }, async (base) => {
    const h = { Origin: base, 'Content-Type': 'application/json' }
    const made = await (await fetch(base + '/api/admin/users', { method: 'POST', headers: h, body: JSON.stringify({ name: 'Bis', login: 'bis', role: 'admin' }) })).json()
    const demo = (await (await fetch(base + '/api/me')).json()).user
    const r = await fetch(base + `/api/admin/users/${demo.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ role: 'author' }) })
    assert.equal(r.status, 200)
    const now = (await (await fetch(base + '/api/me')).json()).user
    assert.equal(now.role, 'admin')
    assert.equal(now.login, made.user.login)
  }))

test('mode démo : après « Se déconnecter », on peut se connecter à un autre compte', () =>
  withServer({ LOOKOUT_DEMO: '1' }, async (base) => {
    const h = { Origin: base, 'Content-Type': 'application/json' }
    const out = await fetch(base + '/api/logout', { method: 'POST', headers: h })
    const cookie = out.headers.getSetCookie().find((c) => c.startsWith('lookout_nodemo='))
    assert.ok(cookie, 'cookie posé')
    const jar = { ...h, Cookie: cookie.split(';')[0] }
    // Plus de connexion d'office : l'écran de connexion s'affiche.
    assert.equal((await fetch(base + '/api/me', { headers: jar })).status, 401)
    // « Revenir au compte de la démo » enlève le cookie.
    const back = await fetch(base + '/api/demo/resume', { method: 'POST', headers: jar })
    assert.equal(back.status, 200)
    assert.match(back.headers.getSetCookie().join(), /lookout_nodemo=;/)
  }))

test('sans mode démo : pas de cookie à la déconnexion, pas de route de reprise', () =>
  withServer({}, async (base) => {
    const h = { Origin: base, 'Content-Type': 'application/json' }
    const out = await fetch(base + '/api/logout', { method: 'POST', headers: h })
    assert.ok(!out.headers.getSetCookie().some((c) => c.startsWith('lookout_nodemo=')))
    assert.equal((await fetch(base + '/api/demo/resume', { method: 'POST', headers: h })).status, 404)
  }))

test('mode démo : passer d\'un compte à l\'autre sans mot de passe', () =>
  withServer({ LOOKOUT_DEMO: '1' }, async (base) => {
    const h = { Origin: base, 'Content-Type': 'application/json' }
    const made = await (await fetch(base + '/api/admin/users', { method: 'POST', headers: h, body: JSON.stringify({ name: 'Léa', login: 'lea', role: 'author' }) })).json()
    const list = (await (await fetch(base + '/api/demo/accounts')).json()).users
    assert.deepEqual(list.map((u) => u.login).sort(), ['demo', 'lea'])
    const r = await fetch(base + '/api/demo/switch', { method: 'POST', headers: h, body: JSON.stringify({ userId: made.user.id }) })
    assert.equal(r.status, 200)
    const session = r.headers.getSetCookie().filter((c) => c.startsWith('lookout_session=')).pop()
    const me = await (await fetch(base + '/api/me', { headers: { Cookie: session.split(';')[0] } })).json()
    assert.equal(me.user.login, 'lea')
    assert.equal(me.user.mustChange, false) // pas de mot de passe à choisir
    assert.equal((await fetch(base + '/api/demo/switch', { method: 'POST', headers: h, body: JSON.stringify({ userId: 999 }) })).status, 404)
  }))

test('sans mode démo : impossible de changer de compte sans mot de passe', () =>
  withServer({}, async (base) => {
    const h = { Origin: base, 'Content-Type': 'application/json' }
    // Pas connecté : refusé avant même de savoir si la route existe.
    assert.notEqual((await fetch(base + '/api/demo/switch', { method: 'POST', headers: h, body: JSON.stringify({ userId: 1 }) })).status, 200)
    assert.notEqual((await fetch(base + '/api/demo/accounts')).status, 200)
  }))
