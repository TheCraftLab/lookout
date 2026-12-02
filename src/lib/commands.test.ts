import { describe, expect, it } from 'vitest'
import { filterCommands, fold, type Command } from './commands'

const cmd = (id: string, label: string, group = 'Projet', words = ''): Command => ({ id, label, group, words, run: () => {} })
const list = [
  cmd('rename', 'Renommer le projet'),
  cmd('theme', 'Thème sombre', 'Affichage', 'theme dark light'),
  cmd('export', 'Exporter…', 'Fichiers'),
]

describe('palette de commandes', () => {
  it('ignore les accents et les majuscules', () => {
    expect(fold('Thème Échap')).toBe('theme echap')
    expect(filterCommands(list, 'THEME').map((c) => c.id)).toEqual(['theme'])
  })
  it('chaque mot tapé doit se trouver quelque part', () => {
    expect(filterCommands(list, 'renom projet').map((c) => c.id)).toEqual(['rename'])
    expect(filterCommands(list, 'renom fichier')).toEqual([])
  })
  it('cherche aussi dans le groupe et les mots cachés', () => {
    expect(filterCommands(list, 'fichiers').map((c) => c.id)).toEqual(['export'])
    expect(filterCommands(list, 'dark').map((c) => c.id)).toEqual(['theme'])
  })
  it('sans rien taper, tout est là', () => {
    expect(filterCommands(list, '  ')).toHaveLength(3)
  })
})
