import { afterEach, describe, expect, test } from 'vitest'
import { _setFlagsForTest, canTest, isOn, setChannel, setFlag } from './flags'

describe('interrupteurs des fonctions en test', () => {
  afterEach(() => {
    _setFlagsForTest([])
    setChannel('stable')
  })

  test('en prod, tout est éteint, même allumé à la main', () => {
    _setFlagsForTest([{ id: 'essai', label: 'Essai', help: '' }])
    setChannel('stable')
    setFlag('essai', true)
    expect(canTest()).toBe(false)
    expect(isOn('essai')).toBe(false)
  })

  test('en bêta, éteint par défaut, allumable', () => {
    _setFlagsForTest([{ id: 'essai', label: 'Essai', help: '' }])
    setChannel('edge')
    expect(isOn('essai')).toBe(false)
    setFlag('essai', true)
    expect(isOn('essai')).toBe(true)
  })

  test("sur l'aperçu d'une PR, allumé par défaut, éteignable", () => {
    _setFlagsForTest([{ id: 'essai', label: 'Essai', help: '' }])
    setChannel('preview')
    expect(isOn('essai')).toBe(true)
    setFlag('essai', false)
    expect(isOn('essai')).toBe(false)
  })

  test('un interrupteur inconnu est toujours éteint', () => {
    setChannel('preview')
    expect(isOn('inconnu')).toBe(false)
  })

  test('un canal inconnu compte comme la prod', () => {
    setChannel('nimporte')
    expect(canTest()).toBe(false)
  })
})
