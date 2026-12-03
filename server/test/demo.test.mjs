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
