import { afterEach, describe, expect, test } from 'vitest'
import { clockOffset, noteServerDate, now } from './clock'

describe("l'heure du serveur", () => {
  afterEach(() => noteServerDate(new Date().toUTCString(), Date.now()))

  test('un petit écart est ignoré', () => {
    const t = Date.now()
    noteServerDate(new Date(t + 2000).toUTCString(), t, t)
    expect(clockOffset()).toBe(0)
  })

  test("un appareil en retard d'une heure date à l'heure du serveur", () => {
    const t = Date.now()
    noteServerDate(new Date(t + 3_600_000).toUTCString(), t, t)
    expect(Math.abs(now() - (t + 3_600_000))).toBeLessThan(2000)
  })

  test('un en-tête illisible ne change rien', () => {
    const t = Date.now()
    noteServerDate(new Date(t + 3_600_000).toUTCString(), t, t)
    const before = clockOffset()
    noteServerDate('n’importe quoi', t, t)
    expect(clockOffset()).toBe(before)
  })
})
