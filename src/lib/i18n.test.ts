// Tests des traductions.
import { afterEach, describe, expect, it } from 'vitest'
import { setLang, t } from './i18n'

afterEach(() => setLang('fr'))

describe('t()', () => {
  it('garde le français par défaut', () => {
    expect(t('Se connecter')).toBe('Se connecter')
  })
  it('traduit en anglais', () => {
    setLang('en')
    expect(t('Se connecter')).toBe('Log in')
  })
  it('remplace les valeurs entre accolades', () => {
    setLang('en')
    expect(t('Bonjour {name}', { name: 'Léa' })).toBe('Hello Léa')
  })
})
