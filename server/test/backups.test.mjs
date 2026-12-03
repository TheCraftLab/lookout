// Copies de sécurité d'un compte (avant la suppression d'un projet).
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dataDir = mkdtempSync(path.join(tmpdir(), 'lookout-copies-'))
process.env.DATA_DIR = dataDir
const { saveAccountCopy } = await import('../dist/backups.js')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
after(() => rmSync(dataDir, { recursive: true, force: true }))

test("les copies d'un compte ne touchent pas celles d'un autre (lea / lea-m)", async () => {
  for (let i = 0; i < 12; i++) {
    saveAccountCopy('lea-m', Buffer.from('copie'))
    await wait(2)
  }
  const mine = saveAccountCopy('lea', Buffer.from('copie de lea'))
  assert.ok(existsSync(path.join(dataDir, mine)))
  assert.equal(readdirSync(path.join(dataDir, 'backups/comptes/lea-m')).length, 10) // les 10 dernières
  assert.equal(readdirSync(path.join(dataDir, 'backups/comptes/lea')).length, 1)
})

test('un identifiant « .. » reste dans son dossier', () => {
  const file = saveAccountCopy('..', Buffer.from('x'))
  assert.match(file, /^backups\/comptes\/_\.\.\//)
  assert.ok(existsSync(path.join(dataDir, file)))
})
