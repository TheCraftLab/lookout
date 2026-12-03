// Tests de la fusion entre deux appareils (quand les deux ont écrit).
import { describe, expect, it } from 'vitest'
import type { Library } from '../types'
import { newLibrary } from './storage'
import { merge } from './sync'

// Deux copies d'une même bibliothèque, comme sur deux appareils.
function twoDevices(): [Library, Library] {
  const base = newLibrary()
  return [structuredClone(base), structuredClone(base)]
}

describe('merge', () => {
  it('garde le chapitre modifié le plus récemment', () => {
    const [pc, phone] = twoDevices()
    pc.projects[0].chapters[0] = { ...pc.projects[0].chapters[0], content: 'Version PC', updatedAt: 1000 }
    phone.projects[0].chapters[0] = { ...phone.projects[0].chapters[0], content: 'Version téléphone', updatedAt: 2000 }
    expect(merge(pc, phone).projects[0].chapters[0].content).toBe('Version téléphone')
  })
  it('garde les chapitres ajoutés des deux côtés', () => {
    const [pc, phone] = twoDevices()
    const chap = pc.projects[0].chapters[0]
    pc.projects[0].chapters.push({ ...chap, id: 'pc2', title: 'Ajouté sur le PC' })
    phone.projects[0].chapters.push({ ...chap, id: 'tel2', title: 'Ajouté sur le téléphone' })
    const titles = merge(pc, phone).projects[0].chapters.map((c) => c.title)
    expect(titles).toContain('Ajouté sur le PC')
    expect(titles).toContain('Ajouté sur le téléphone')
  })
  it('un projet supprimé sur un appareil ne revient pas par l\'autre', () => {
    const [pc, phone] = twoDevices()
    const extra = { ...pc.projects[0], id: 'p2', name: 'Brouillon' }
    pc.projects.push(extra)
    phone.projects.push(structuredClone(extra))
    // Supprimé sur le PC, encore présent sur le téléphone
    pc.projects = pc.projects.filter((p) => p.id !== 'p2')
    pc.deleted.push('p2')
    expect(merge(pc, phone).projects.map((p) => p.id)).not.toContain('p2')
    expect(merge(phone, pc).projects.map((p) => p.id)).not.toContain('p2')
  })
  it('garde un projet archivé', () => {
    const [pc, phone] = twoDevices()
    pc.projects[0] = { ...pc.projects[0], archived: true }
    expect(merge(pc, phone).projects[0].archived).toBe(true)
  })
  it('ne perd aucune idée', () => {
    const [pc, phone] = twoDevices()
    pc.ideas.push({ id: 'i1', text: 'Idée du PC', createdAt: 1, projectId: '', chapterId: '' })
    phone.ideas.push({ id: 'i2', text: 'Idée du téléphone', createdAt: 2, projectId: '', chapterId: '' })
    expect(merge(pc, phone).ideas.map((i) => i.text).sort()).toEqual(['Idée du PC', 'Idée du téléphone'])
  })
})

// Changements faits sur un autre appareil (bugs #8, #9, #10)
describe('merge, réglages du projet et idées', () => {
  it('garde le renommage du projet fait sur l\'autre appareil', () => {
    const [pc, phone] = twoDevices()
    phone.projects[0] = { ...phone.projects[0], name: 'Nouveau nom', metaUpdatedAt: 5000 }
    expect(merge(pc, phone).projects[0].name).toBe('Nouveau nom')
    expect(merge(phone, pc).projects[0].name).toBe('Nouveau nom')
  })
  it('garde l\'ordre des chapitres du côté le plus récent', () => {
    const [pc, phone] = twoDevices()
    const chap = pc.projects[0].chapters[0]
    const two = { ...chap, id: 'c2', title: 'Deux' }
    pc.projects[0].chapters = [chap, two]
    phone.projects[0] = { ...phone.projects[0], chapters: [two, chap], metaUpdatedAt: 5000 }
    expect(merge(pc, phone).projects[0].chapters.map((c) => c.id)).toEqual(['c2', chap.id])
  })
  it('les chapitres restent départagés un par un', () => {
    const [pc, phone] = twoDevices()
    phone.projects[0] = { ...phone.projects[0], name: 'Nouveau nom', metaUpdatedAt: 5000 }
    pc.projects[0].chapters[0] = { ...pc.projects[0].chapters[0], content: 'Écrit sur le PC', updatedAt: Date.now() + 1000 }
    const merged = merge(pc, phone).projects[0]
    expect(merged.name).toBe('Nouveau nom')
    expect(merged.chapters[0].content).toBe('Écrit sur le PC')
  })
  it('garde le titre de chapitre renommé ailleurs', () => {
    const [pc, phone] = twoDevices()
    const c = phone.projects[0].chapters[0]
    phone.projects[0].chapters[0] = { ...c, title: 'Titre neuf', updatedAt: c.updatedAt + 1 }
    expect(merge(pc, phone).projects[0].chapters[0].title).toBe('Titre neuf')
  })
  it('une idée supprimée ne revient pas', () => {
    const [pc, phone] = twoDevices()
    const idea = { id: 'i1', text: 'Idée', createdAt: 1, projectId: '', chapterId: '' }
    phone.ideas.push(idea)
    pc.deleted.push('i1') // supprimée sur le PC
    expect(merge(pc, phone).ideas).toEqual([])
    expect(merge(phone, pc).ideas).toEqual([])
  })
})
