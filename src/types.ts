// Les « types » décrivent la forme de nos données.
// TypeScript vérifie qu'on les utilise toujours correctement.

export type ChapterStatus = 'idee' | 'brouillon' | 'relire' | 'fini'

// Une note en marge. Elle est accrochée à un passage par son texte
// (« quote ») : si tu modifies le passage, la note reste dans la liste.
export type NoteKind = 'verifier' | 'incoherence' | 'idee' | 'note' | 'commentaire' // commentaire : d'un relecteur (#21), jamais enregistré comme note
export type MarginNote = {
  id: string
  quote: string
  text: string
  kind: NoteKind
  pos: number // où était le passage à la création (pour choisir s'il apparaît plusieurs fois)
  createdAt: number
  by?: string // commentaire d'un relecteur : son nom (#21)
}

export type Chapter = {
  id: string
  title: string
  content: string // le texte, en Markdown
  updatedAt: number // date en millisecondes
  summary: string // résumé d'une ligne (vue plan)
  status: ChapterStatus
  notes: MarginNote[]
}

export type ProjectGoal = {
  words: number // 0 = pas d'objectif
  deadline: string // "2027-06-30", ou vide
}

// Un exercice d'écriture : l'énoncé de départ, affiché au-dessus du texte.
// L'objectif de mots et la date limite sont ceux du projet (goal).
export type ExerciseConstraint = { id: string; text: string; done: boolean }
export type Exercise = {
  premise: string // le point de départ
  constraints: ExerciseConstraint[] // à cocher au fil de l'écriture
  work: string // ce qu'on veut travailler
  done: boolean // exercice terminé
  createdAt: number
}

export type Project = {
  id: string
  name: string
  chapters: Chapter[]
  universeId: string // l'univers (fiches) utilisé par ce projet
  goal: ProjectGoal
  history: Record<string, number> // nombre de mots du projet, jour par jour
  archived: boolean // rangé dans « Projets archivés » : gardé, mais hors de la liste
  exercise?: Exercise // présent seulement si ce projet est un exercice
  // Date de la dernière modification du projet lui-même (nom, objectif,
  // archivage, énoncé, ordre des chapitres, univers), pas de son texte.
  // Sert à départager deux appareils. Absente dans les anciennes données.
  metaUpdatedAt?: number
}

// ---------- L'univers fictif ----------

export type EntryType = 'personnage' | 'lieu' | 'objet' | 'evenement' | 'concept'

export type Relation = {
  targetId: string // l'autre fiche
  label: string // « ancien collègue », « lui appartient »...
}

// Une fiche : un personnage, un lieu, un objet, un événement ou un mot du glossaire.
export type Entry = {
  id: string
  type: EntryType
  name: string
  aliases: string[] // autres noms reconnus dans le texte (« Rourke », « le guetteur »)
  fields: Record<string, string> // rôle, apparence, description... selon le type
  relations: Relation[]
  image: string // image réduite, en « data URL » (texte), ou vide
  date: string // pour les événements : "1983", "1983-10" ou "1983-10-12"
  updatedAt: number
}

export type Universe = {
  id: string
  name: string
  entries: Entry[]
  updatedAt: number
}

// Une idée notée en vitesse avec Ctrl+K.
export type Idea = {
  id: string
  text: string
  createdAt: number
  projectId: string
  chapterId: string
}

export type FocusMode = 'phrase' | 'paragraphe' | 'aucun'

// Fond sonore : rien, une playlist YouTube, ou un de tes fichiers audio
// (« file: » suivi de son identifiant).
export type Sound = 'silence' | 'youtube' | `file:${string}`

export type Settings = {
  focus: FocusMode
  typewriter: boolean // la ligne en cours reste au milieu de l'écran
  goal: number // objectif de mots par séance (0 = pas d'objectif)
  timerMinutes: number // durée du minuteur (0 = séance libre, sans fin)
  sound: Sound // fond sonore
  youtubeUrl: string // lien de playlist ou de vidéo YouTube
  volume: number // de 0 à 1
  theme: 'clair' | 'sombre' | 'systeme' // « systeme » : suit le réglage de l'ordinateur
}

export const DEFAULT_SETTINGS: Settings = {
  focus: 'phrase',
  typewriter: false,
  goal: 500,
  timerMinutes: 25,
  sound: 'silence',
  youtubeUrl: '',
  volume: 0.5,
  theme: 'systeme',
}

// Pour compter les « mots écrits aujourd'hui » : on additionne
// les mots gagnés (ou perdus) à chaque frappe. Un import ne compte pas.
export type DailyStats = {
  day: string // "2026-12-01"
  written: number
}

// Tout ce qu'on sauvegarde dans le navigateur.
export type Library = {
  version: 1
  projects: Project[]
  universes: Universe[]
  ideas: Idea[]
  currentProjectId: string
  currentChapterId: string
  settings: Settings
  stats: DailyStats
  // Identifiants des projets, chapitres et fiches supprimés : un autre
  // appareil qui les a encore ne doit pas les faire revenir.
  deleted: string[]
}
