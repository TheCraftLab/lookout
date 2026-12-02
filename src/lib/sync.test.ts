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
  it('ne perd aucune idée', () => {
    const [pc, phone] = twoDevices()
    pc.ideas.push({ id: 'i1', text: 'Idée du PC', createdAt: 1, projectId: '', chapterId: '' })
    phone.ideas.push({ id: 'i2', text: 'Idée du téléphone', createdAt: 2, projectId: '', chapterId: '' })
    expect(merge(pc, phone).ideas.map((i) => i.text).sort()).toEqual(['Idée du PC', 'Idée du téléphone'])
  })
})
