// Tests du renommage d'une fiche dans tout le texte.
import { describe, expect, it } from 'vitest'
import { applyRename, countRename, renamePairs } from './rename'

describe('renommer une fiche', () => {
  const pairs = renamePairs('Elias Rourke', 'Elian Rourke', 'personnage')

  it('remplace le nom complet et le prénom seul', () => {
    expect(applyRename('Elias Rourke monta. Elias souffla.', pairs)).toBe('Elian Rourke monta. Elian souffla.')
  })
  it('garde les majuscules', () => {
    expect(applyRename('« ELIAS ! » cria-t-elle.', pairs)).toBe('« ELIAN ! » cria-t-elle.')
  })
  it('ne touche pas un mot qui contient le nom', () => {
    expect(applyRename('Eliasson et Elias.', pairs)).toBe('Eliasson et Elian.')
  })
  it('compte les endroits à changer', () => {
    expect(countRename('Elias Rourke, puis Elias, puis ELIAS.', pairs)).toBe(3)
  })
  it('pas de prénom seul pour un lieu', () => {
    expect(renamePairs('Port Haven', 'Port Hollow', 'lieu')).toEqual([{ from: 'Port Haven', to: 'Port Hollow' }])
  })
  it("un surnom en minuscule garde la majuscule de début de phrase", () => {
    const p = renamePairs('le guetteur', 'la vigie', 'personnage')
    expect(applyRename('Le guetteur dort. On voit le guetteur.', p)).toBe('La vigie dort. On voit la vigie.')
  })
  it('rien à faire si le nom ne change pas', () => {
    expect(renamePairs('Elias', 'Elias', 'personnage')).toEqual([])
  })
})
