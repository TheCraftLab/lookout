// Un « hook » personnalisé : il regroupe toutes les données de l'appli
// et les actions pour les modifier. Les composants n'ont qu'à l'appeler.

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  type Chapter,
  type ChapterStatus,
  type Entry,
  type EntryType,
  type Idea,
  type Library,
  type MarginNote,
  type Project,
  type ProjectGoal,
  type Settings,
  type Universe,
  type ExerciseConstraint,
} from '../types'
import { newUniverse, normalizeLibrary } from '../lib/migrate'
import { newId, prepareLibrary, saveLibrary, today } from '../lib/storage'
import { countWords } from '../lib/text'
import { t } from '../lib/i18n'

export type SaveState = 'saved' | 'pending' | 'error'

// Un chapitre neuf, avec tous ses champs.
function makeChapter(title: string, content = ''): Chapter {
  return { id: newId(), title, content, updatedAt: Date.now(), summary: '', status: 'brouillon', notes: [] }
}

const projectWords = (p: Project) => p.chapters.reduce((s, c) => s + countWords(c.content), 0)

// « initial » : la bibliothèque chargée au démarrage (serveur ou copie locale).
export function useLibrary(initial: Library) {
  const [lib, setLib] = useState<Library>(() => prepareLibrary(initial))
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [savedAt, setSavedAt] = useState<Date>(new Date())
  const firstRender = useRef(true)

  // Sauvegarde automatique : 800 ms après la dernière modification.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    setSaveState('pending')
    const timer = setTimeout(() => {
      const ok = saveLibrary(lib)
      setSaveState(ok ? 'saved' : 'error')
      if (ok) setSavedAt(new Date())
    }, 800)
    return () => clearTimeout(timer) // on annule si on retape avant 800 ms
  }, [lib])

  // Sauvegarde immédiate (Ctrl+S)
  const saveNow = useCallback(() => {
    const ok = saveLibrary(lib)
    setSaveState(ok ? 'saved' : 'error')
    if (ok) setSavedAt(new Date())
  }, [lib])

  const project = lib.projects.find((p) => p.id === lib.currentProjectId) ?? lib.projects[0]
  const chapter = project.chapters.find((c) => c.id === lib.currentChapterId) ?? project.chapters[0]
  const universe = lib.universes.find((u) => u.id === project.universeId) ?? lib.universes[0]

  // Petit outil : modifie le projet en cours sans toucher aux autres.
  const updateProject = (l: Library, id: string, change: (p: Project) => Project): Library => ({
    ...l,
    projects: l.projects.map((p) => (p.id === id ? change(p) : p)),
  })
  // Pareil, pour un changement du projet lui-même (nom, objectif, ordre des
  // chapitres...) : on note l'heure, pour qu'un autre appareil ne l'annule pas.
  const updateProjectMeta = (l: Library, id: string, change: (p: Project) => Project): Library =>
    updateProject(l, id, (p) => ({ ...change(p), metaUpdatedAt: Date.now() }))

  // Mots tapés depuis l'ouverture de l'appli (pour l'objectif de séance).
  const [typedSinceOpen, setTypedSinceOpen] = useState(0)

  const updateContent = (content: string) => {
    const delta = countWords(content) - countWords(chapter.content) // mots gagnés ou perdus
    setTypedSinceOpen((t) => t + delta)
    setLib((l) => {
      const next = updateProject(l, project.id, (p) => {
        const updated = { ...p, chapters: p.chapters.map((c) => (c.id === chapter.id ? { ...c, content, updatedAt: Date.now() } : c)) }
        // On note le nombre de mots du projet pour aujourd'hui (courbe de l'objectif).
        return { ...updated, history: { ...p.history, [today()]: projectWords(updated) } }
      })
      // Nouveau jour : le compteur « aujourd'hui » repart de zéro.
      const written = l.stats.day === today() ? l.stats.written : 0
      next.stats = { day: today(), written: written + delta }
      return next
    })
  }

  // Remet un ancien texte dans un chapitre (historique des versions).
  // Ça ne compte pas comme des mots écrits.
  const restoreContent = (chapterId: string, content: string) =>
    setLib((l) =>
      updateProject(l, project.id, (p) => ({
        ...p,
        chapters: p.chapters.map((c) => (c.id === chapterId ? { ...c, content, updatedAt: Date.now() } : c)),
      })),
    )

  const selectChapter = (id: string) => setLib((l) => ({ ...l, currentChapterId: id }))

  const selectProject = (id: string) =>
    setLib((l) => {
      const p = l.projects.find((x) => x.id === id)
      return p ? { ...l, currentProjectId: id, currentChapterId: p.chapters[0].id } : l
    })

  const addChapter = () => {
    const c = makeChapter(t('Chapitre {n}', { n: project.chapters.length + 1 }))
    setLib((l) => ({
      ...updateProjectMeta(l, project.id, (p) => ({ ...p, chapters: [...p.chapters, c] })),
      currentChapterId: c.id,
    }))
  }

  const renameChapter = (id: string, title: string) =>
    setLib((l) =>
      updateProject(l, project.id, (p) => ({
        ...p,
        chapters: p.chapters.map((c) => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c)),
      })),
    )

  const deleteChapter = (id: string) =>
    setLib((l) => {
      if (project.chapters.length <= 1) return l // on garde toujours au moins un chapitre
      const rest = project.chapters.filter((c) => c.id !== id)
      return {
        ...updateProjectMeta(l, project.id, (p) => ({ ...p, chapters: rest })),
        currentChapterId: l.currentChapterId === id ? rest[0].id : l.currentChapterId,
        deleted: [...l.deleted, id],
      }
    })

  const moveChapter = (id: string, delta: -1 | 1) =>
    setLib((l) =>
      updateProjectMeta(l, project.id, (p) => {
        const i = p.chapters.findIndex((c) => c.id === id)
        const j = i + delta
        if (i < 0 || j < 0 || j >= p.chapters.length) return p
        const chapters = [...p.chapters]
        ;[chapters[i], chapters[j]] = [chapters[j], chapters[i]]
        return { ...p, chapters }
      }),
    )

  const addProject = (name = t('Nouveau projet'), chapters?: { title: string; content: string }[]) => {
    const list = (chapters ?? [{ title: t('Chapitre 1'), content: '' }]).map((c) => makeChapter(c.title, c.content))
    // Un nouveau projet partage l'univers du projet en cours.
    const p: Project = { id: newId(), name, chapters: list, universeId: universe.id, goal: { words: 0, deadline: '' }, history: {}, archived: false }
    setLib((l) => ({ ...l, projects: [...l.projects, p], currentProjectId: p.id, currentChapterId: list[0].id }))
  }

  // Archiver ou supprimer un projet : s'il était ouvert, on passe à un
  // autre projet actif (ou à un projet neuf s'il n'en reste aucun).
  // L'univers n'est jamais supprimé : d'autres projets peuvent s'en servir.
  const leaveProject = (l: Library, gone: string): Library => {
    if (l.currentProjectId !== gone) return l
    const other = l.projects.find((p) => p.id !== gone && !p.archived)
    if (other) return { ...l, currentProjectId: other.id, currentChapterId: other.chapters[0].id }
    const c = makeChapter(t('Chapitre 1'))
    const p: Project = { id: newId(), name: t('Nouveau projet'), chapters: [c], universeId: universe.id, goal: { words: 0, deadline: '' }, history: {}, archived: false }
    return { ...l, projects: [...l.projects, p], currentProjectId: p.id, currentChapterId: c.id }
  }

  const archiveProject = (id: string, archived: boolean) =>
    setLib((l) => {
      const next = updateProjectMeta(l, id, (p) => ({ ...p, archived }))
      return archived ? leaveProject(next, id) : next
    })

  const deleteProject = (id: string) =>
    setLib((l) => leaveProject({ ...l, projects: l.projects.filter((p) => p.id !== id), deleted: [...l.deleted, id] }, id))

  // ---- Exercices d'écriture ----
  // Les contraintes arrivent en texte, une par ligne. En modifiant un énoncé,
  // une contrainte déjà cochée qui reste la même garde sa coche.
  const toConstraints = (lines: string[], before: ExerciseConstraint[] = []): ExerciseConstraint[] =>
    lines
      .map((x) => x.trim())
      .filter(Boolean)
      .map((text) => before.find((c) => c.text === text) ?? { id: newId(), text, done: false })
  type ExerciseForm = { title: string; premise: string; constraints: string[]; work: string; words: number; deadline: string }
  const addExercise = (f: ExerciseForm) => {
    const c = makeChapter(t('Chapitre 1'))
    const p: Project = {
      id: newId(), name: f.title.trim() || t('Nouvel exercice'), chapters: [c], universeId: universe.id,
      goal: { words: f.words, deadline: f.deadline }, history: {}, archived: false,
      exercise: { premise: f.premise.trim(), constraints: toConstraints(f.constraints), work: f.work.trim(), done: false, createdAt: Date.now() },
    }
    setLib((l) => ({ ...l, projects: [...l.projects, p], currentProjectId: p.id, currentChapterId: c.id }))
  }
  // Modifier l'énoncé (ou faire d'un projet existant un exercice)
  const setExercise = (id: string, f: ExerciseForm) =>
    setLib((l) =>
      updateProjectMeta(l, id, (p) => ({
        ...p,
        name: f.title.trim() || p.name,
        goal: { words: f.words, deadline: f.deadline },
        exercise: {
          premise: f.premise.trim(),
          constraints: toConstraints(f.constraints, p.exercise?.constraints),
          work: f.work.trim(),
          done: p.exercise?.done ?? false,
          createdAt: p.exercise?.createdAt ?? Date.now(),
        },
      })),
    )
  const toggleConstraint = (projectId: string, constraintId: string) =>
    setLib((l) =>
      updateProjectMeta(l, projectId, (p) =>
        p.exercise
          ? { ...p, exercise: { ...p.exercise, constraints: p.exercise.constraints.map((c) => (c.id === constraintId ? { ...c, done: !c.done } : c)) } }
          : p,
      ),
    )
  const setExerciseDone = (id: string, done: boolean) =>
    setLib((l) => updateProjectMeta(l, id, (p) => (p.exercise ? { ...p, exercise: { ...p.exercise, done } } : p)))

  const renameProject = (id: string, name: string) =>
    setLib((l) => updateProjectMeta(l, id, (p) => ({ ...p, name })))

  const importChapters = (chapters: { title: string; content: string }[]) => {
    const list = chapters.map((c) => makeChapter(c.title, c.content))
    setLib((l) => ({
      ...updateProjectMeta(l, project.id, (p) => ({ ...p, chapters: [...p.chapters, ...list] })),
      currentChapterId: list[0].id,
    }))
  }

  // Remplace toute la bibliothèque (textes reçus du Raspberry Pi).
  // On garde le chapitre ouvert s'il existe encore.
  const replaceLibrary = (incoming: Library) =>
    setLib((l) => {
      const next: Library = normalizeLibrary({ ...incoming, settings: { ...DEFAULT_SETTINGS, ...incoming.settings } })
      const p = next.projects.find((x) => x.id === l.currentProjectId)
      if (p && p.chapters.some((c) => c.id === l.currentChapterId)) {
        next.currentProjectId = l.currentProjectId
        next.currentChapterId = l.currentChapterId
      }
      return next
    })

  // ---------- Navigation ----------

  // Ouvre un chapitre, même dans un autre projet.
  const openChapter = (projectId: string, chapterId: string) =>
    setLib((l) => ({ ...l, currentProjectId: projectId, currentChapterId: chapterId }))

  // ---------- Univers et fiches ----------

  const updateUniverse = (l: Library, id: string, change: (u: Universe) => Universe): Library => ({
    ...l,
    universes: l.universes.map((u) => (u.id === id ? { ...change(u), updatedAt: Date.now() } : u)),
  })

  const addEntry = (type: EntryType, name = t('Nouvelle fiche')): string => {
    const e: Entry = { id: newId(), type, name, aliases: [], fields: {}, relations: [], image: '', date: '', updatedAt: Date.now() }
    setLib((l) => updateUniverse(l, universe.id, (u) => ({ ...u, entries: [...u.entries, e] })))
    return e.id
  }

  const updateEntry = (id: string, patch: Partial<Entry>) =>
    setLib((l) =>
      updateUniverse(l, universe.id, (u) => ({
        ...u,
        entries: u.entries.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: Date.now() } : e)),
      })),
    )

  // Supprime une fiche, et les relations qui pointaient vers elle.
  const deleteEntry = (id: string) =>
    setLib((l) =>
      updateUniverse({ ...l, deleted: [...l.deleted, id] }, universe.id, (u) => ({
        ...u,
        entries: u.entries
          .filter((e) => e.id !== id)
          .map((e) => (e.relations.some((r) => r.targetId === id) ? { ...e, relations: e.relations.filter((r) => r.targetId !== id), updatedAt: Date.now() } : e)),
      })),
    )

  const renameUniverse = (name: string) => setLib((l) => updateUniverse(l, universe.id, (u) => ({ ...u, name })))

  // Crée un univers vide et le donne au projet en cours.
  const addUniverse = (name: string) => {
    const u = newUniverse(name)
    setLib((l) => ({ ...updateProjectMeta(l, project.id, (p) => ({ ...p, universeId: u.id })), universes: [...l.universes, u] }))
  }

  const setProjectUniverse = (universeId: string) =>
    setLib((l) => updateProjectMeta(l, project.id, (p) => ({ ...p, universeId })))

  // ---------- Plan et objectif ----------

  const updateChapterMeta = (id: string, patch: { title?: string; summary?: string; status?: ChapterStatus }) =>
    setLib((l) =>
      updateProject(l, project.id, (p) => ({
        ...p,
        chapters: p.chapters.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c)),
      })),
    )

  // Déplace un chapitre à une nouvelle position (glisser-déposer).
  const reorderChapter = (id: string, toIndex: number) =>
    setLib((l) =>
      updateProjectMeta(l, project.id, (p) => {
        const from = p.chapters.findIndex((c) => c.id === id)
        if (from < 0) return p
        const chapters = [...p.chapters]
        const [moved] = chapters.splice(from, 1)
        chapters.splice(Math.max(0, Math.min(toIndex, chapters.length)), 0, moved)
        return { ...p, chapters }
      }),
    )

  const setProjectGoal = (goal: ProjectGoal) => setLib((l) => updateProjectMeta(l, project.id, (p) => ({ ...p, goal })))

  // Chercher et remplacer : applique d'un coup les nouveaux textes.
  const applyReplacements = (
    chapters: { projectId: string; chapterId: string; content: string }[],
    entries: { entryId: string; patch: Partial<Entry> }[],
  ) =>
    setLib((l) => {
      let next = l
      for (const c of chapters) {
        next = updateProject(next, c.projectId, (p) => ({
          ...p,
          chapters: p.chapters.map((x) => (x.id === c.chapterId ? { ...x, content: c.content, updatedAt: Date.now() } : x)),
        }))
      }
      for (const e of entries) {
        next = {
          ...next,
          universes: next.universes.map((u) => ({
            ...u,
            entries: u.entries.map((x) => (x.id === e.entryId ? { ...x, ...e.patch, updatedAt: Date.now() } : x)),
          })),
        }
      }
      return next
    })

  // ---------- Notes en marge et idées ----------

  const updateNotes = (chapterId: string, change: (notes: MarginNote[]) => MarginNote[]) =>
    setLib((l) =>
      updateProject(l, project.id, (p) => ({
        ...p,
        chapters: p.chapters.map((c) => (c.id === chapterId ? { ...c, notes: change(c.notes), updatedAt: Date.now() } : c)),
      })),
    )
  const addNote = (note: Omit<MarginNote, 'id' | 'createdAt'>): string => {
    const id = newId()
    updateNotes(chapter.id, (n) => [...n, { ...note, id, createdAt: Date.now() }])
    return id
  }
  const updateNote = (id: string, patch: Partial<MarginNote>) =>
    updateNotes(chapter.id, (n) => n.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const deleteNote = (id: string) => updateNotes(chapter.id, (n) => n.filter((x) => x.id !== id))

  const addIdea = (text: string) => {
    const idea: Idea = { id: newId(), text, createdAt: Date.now(), projectId: project.id, chapterId: chapter.id }
    setLib((l) => ({ ...l, ideas: [idea, ...l.ideas] }))
  }
  // L'identifiant va dans « deleted » : un autre appareil ne la fera pas revenir.
  const deleteIdea = (id: string) => setLib((l) => ({ ...l, ideas: l.ideas.filter((i) => i.id !== id), deleted: [...l.deleted, id] }))

  const setSettings = (s: Partial<Settings>) => setLib((l) => ({ ...l, settings: { ...l.settings, ...s } }))

  const wordsToday = lib.stats.day === today() ? Math.max(0, lib.stats.written) : 0

  return {
    lib,
    project,
    chapter,
    universe,
    saveState,
    savedAt,
    wordsToday,
    typedSinceOpen,
    restoreContent,
    replaceLibrary,
    saveNow,
    updateContent,
    selectChapter,
    selectProject,
    addChapter,
    renameChapter,
    deleteChapter,
    moveChapter,
    addProject,
    renameProject,
    addExercise,
    setExercise,
    toggleConstraint,
    setExerciseDone,
    archiveProject,
    deleteProject,
    importChapters,
    setSettings,
    openChapter,
    addEntry,
    updateEntry,
    deleteEntry,
    renameUniverse,
    addUniverse,
    setProjectUniverse,
    updateChapterMeta,
    reorderChapter,
    setProjectGoal,
    applyReplacements,
    addNote,
    updateNote,
    deleteNote,
    addIdea,
    deleteIdea,
  }
}

export type LibraryApi = ReturnType<typeof useLibrary>
