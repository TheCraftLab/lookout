// Tests des contrôles de l'état du serveur (#29) et de la comparaison de versions (#30).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backupCheck, compareVersions, diskCheck, httpsCheck, offsiteCheck } from '../dist/status.js'

const GB = 1024 ** 3
const now = Date.parse('2026-12-03T12:00:00Z')

test('compare les numéros de version', () => {
  assert.ok(compareVersions('1.10.0', '1.9.3') > 0)
  assert.ok(compareVersions('v1.4.0', '1.3.2') > 0)
  assert.equal(compareVersions('1.4.0-beta', '1.4.0'), 0)
  assert.ok(compareVersions('1.3.2', '1.4.0') < 0)
})

test('HTTPS : vert en HTTPS, orange en local, rouge sinon', () => {
  assert.equal(httpsCheck(true, 'lookout.exemple.fr').level, 'ok')
  assert.equal(httpsCheck(false, 'localhost:8090').level, 'warn')
  assert.equal(httpsCheck(false, '192.168.1.20:8090').level, 'bad')
})

test('sauvegarde : vert si elle a moins de 26 h', () => {
  assert.equal(backupCheck(null, now).level, 'warn')
  assert.equal(backupCheck({ at: '2026-12-03T03:00:00Z' }, now).level, 'ok')
  assert.equal(backupCheck({ at: '2026-12-01T03:00:00Z' }, now).level, 'warn')
  assert.equal(backupCheck({ at: '2026-11-20T03:00:00Z' }, now).level, 'bad')
})

test('copie ailleurs : coupée = orange, ratée = rouge', () => {
  assert.equal(offsiteCheck(false, null, now).level, 'warn')
  assert.equal(offsiteCheck(true, { at: '2026-12-03T03:00:00Z', ok: true, file: 'f', error: '' }, now).level, 'ok')
  assert.equal(offsiteCheck(true, { at: '2026-12-03T03:00:00Z', ok: false, file: 'f', error: '401' }, now).level, 'bad')
})

test('place libre : rouge sous 500 Mo, orange sous 2 Go', () => {
  assert.equal(diskCheck(20 * GB, 100 * GB).level, 'ok')
  assert.equal(diskCheck(1.5 * GB, 100 * GB).level, 'warn')
  assert.equal(diskCheck(0.3 * GB, 100 * GB).level, 'bad')
  assert.equal(diskCheck(null, null).level, 'warn')
})
