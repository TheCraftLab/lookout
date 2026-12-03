// Le composant principal : il assemble toutes les pièces.

import { useFlag } from './lib/flags'
import { EntryPreview } from './components/EntryPreview'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLibrary } from './hooks/useLibrary'
import { useZen } from './hooks/useZen'
import { useSync, type SyncStatus } from './hooks/useSync'
import { AccountPages, type AccountView, type UpdateState } from './components/AccountPages'
import { api as api_, type User } from './lib/api'
import { forgetCache } from './lib/storage'
import type { Boot } from './Root'
import { formatClock, useSession } from './hooks/useSession'
import { Editor } from './components/Editor'
import { Sidebar, type SideRequest } from './components/Sidebar'
import { CommandPalette } from './components/CommandPalette'
import { ExerciseDialog } from './components/ExerciseDialog'
import { BriefCard } from './components/BriefCard'
import type { Command } from './lib/commands'
import { PopMenu } from './components/PopMenu'
import { IconCards, IconCheck, IconClock, IconNote, IconSearch, Logo } from './components/Icons'
import { UniversePage } from './components/UniversePage'
import { EntryDrawer } from './components/EntryDrawer'
import { EMPTY_SEARCH, SearchPanel, type SearchState } from './components/SearchPanel'
import { PlanPage } from './components/PlanPage'
import { TimelinePage } from './components/TimelinePage'
import { findAll, makeSearchRegex } from './lib/search'
import { MarginNotes, NotesPanel, placeNotes, type PlacedNote } from './components/Notes'
import { CommentsPanel } from './components/Comments'
import { useComments } from './hooks/useComments'
import { locateQuote, threadsOf } from './lib/comments'
import { ProofPanel } from './components/ProofPanel'
import { IdeasOverlay } from './components/IdeasOverlay'
import { proofread } from './lib/proofread'
import { typeInfo, types, entrySubtitle, firstName } from './lib/universe'
import type { Mention } from './components/Editor'
import { countNames, makeNameFinder } from './lib/universe'
import type { EntryType } from './types'
import { ExportPanel, ImportPanel, SessionPanel, SettingsPanel, VersionsPanel, type PanelName } from './components/Panels'
import { countWords } from './lib/text'
import { addVersion, flushLocalVersions } from './lib/versions'
import { playFile, setVolume, stopAmbience } from './lib/ambience'
import { flushLocalSounds, getSound, insideClaude, youtubeEmbed } from './lib/sounds'
import { locale, t } from './lib/i18n'
import { applyTheme } from './lib/theme'
import { Tour } from './components/Tour'
import { ShareDialog } from './components/ShareDialog'
import { WhatsNew, hasNews } from './components/WhatsNew'
import { SharedPage } from './components/SharedPage'
import { myShares, sharedWithMe, type MyShare, type SharedWithMe } from './lib/shares'
import { useChapterLock } from './hooks/useChapterLock'

const SNAPSHOT_EVERY_MS = 5 * 60 * 1000 // une version automatique toutes les 5 minutes

// Les grands écrans de l'appli
export type View = 'write' | 'plan' | 'univers' | 'frise' | 'compte' | 'partage'
// Le panneau à droite du texte
type Side = 'fiches' | 'chercher' | 'notes' | 'relecture' | 'commentaires' | null

type AppProps = {
  user: User
  boot: Boot
  onUserChange: (u: User) => void
  onLoggedOut: () => void
}

export default function App({ user, boot, onUserChange, onLoggedOut }: AppProps) {
  const api = useLibrary(boot.library)
  const { zen, enterZen } = useZen()
  const [panel, setPanel] = useState<PanelName>(null)
  const [isFull, setIsFull] = useState(false)
  const [toast, setToast] = useState('')
  const settings = api.lib.settings
  const sync = useSync({ lib: api.lib, replace: api.replaceLibrary, revision: boot.revision, serverJson: boot.serverJson, onLoggedOut })
  const [acctPage, setAcctPage] = useState<AccountView>('compte')
  const [menuOpen, setMenuOpen] = useState(false)
  // Petit écran : la colonne de gauche et les outils s'ouvrent à la demande.
  const [sideOpen, setSideOpen] = useState(false)

  // Partage entre comptes
  const [shares, setShares] = useState<MyShare[]>([])
  const [withMe, setWithMe] = useState<SharedWithMe[]>([])
  const [shareOpen, setShareOpen] = useState(false)
  const [openShared, setOpenShared] = useState<string | null>(null) // « ownerId/projectId »
  const loadShares = useCallback(() => {
    myShares().then(setShares, () => {})
    sharedWithMe().then(setWithMe, () => {})
  }, [])
  useEffect(() => {
    loadShares()
    const id = setInterval(loadShares, 60_000) // un nouveau partage apparaît sans recharger
    return () => clearInterval(id)
  }, [loadShares])
  const [toolsOpen, setToolsOpen] = useState(false)
  // La palette de commandes (Ctrl+P) et les demandes qu'elle fait à la colonne de gauche
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [sideRequest, setSideRequest] = useState<SideRequest>(null)
  // La fenêtre d'un exercice : « new » pour en créer un, sinon l'id du projet dont on modifie l'énoncé
  const [exDialog, setExDialog] = useState<'new' | string | null>(null)
  const [logoutWarn, setLogoutWarn] = useState(false)
  // Le tutoriel s'ouvre tout seul la première fois, sur chaque compte.
  const [tourOpen, setTourOpen] = useState(!user.tourDone)
  const closeTour = () => {
    setTourOpen(false)
    if (!user.tourDone)
      void api_<{ user: User }>('/api/me', 'PATCH', { tourDone: true }).then((r) => onUserChange(r.user), () => {})
  }
  // Après une mise à jour : la fenêtre « Nouveautés », une seule fois (après le tutoriel).
  const [version, setVersion] = useState('')
  const [demo, setDemo] = useState(false) // instance de test : connexion automatique (bandeau « Bêta »)
  const [commit, setCommit] = useState('')
  const [preview, setPreview] = useState(false) // image :pr-N (aperçu d'une PR)
  useEffect(() => {
    void api_<{ version: string; demo?: boolean; commit?: string; channel?: string }>('/api/health').then((h) => {
      setVersion(h.version)
      setPreview(h.channel === 'preview')
      setDemo(!!h.demo)
      setCommit(h.commit ?? '')
    }, () => {})
  }, [])
  // Admin : une nouvelle version publiée ? (#30) Petit lien en bas de la colonne.
  const [newVersion, setNewVersion] = useState('')
  const syncNewVersion = useCallback((u: UpdateState) => setNewVersion(u.newer ? u.latest ?? '' : ''), [])
  useEffect(() => {
    if (user.role !== 'admin') return
    void api_<UpdateState>('/api/admin/update').then((u) => syncNewVersion(u), () => {})
  }, [user.role, syncNewVersion])
  const [newsClosed, setNewsClosed] = useState(false)
  const showNews = !tourOpen && !newsClosed && version !== '' && user.seenVersion !== version && hasNews(version)
  const closeNews = () => {
    setNewsClosed(true)
    void api_<{ user: User }>('/api/me', 'PATCH', { seenVersion: true }).then((r) => onUserChange(r.user), () => {})
  }
  // Bêta (mode démo) : passer d'un compte à l'autre sans se déconnecter.
  const [accounts, setAccounts] = useState<{ id: number; name: string; login: string; role: string }[]>([])
  useEffect(() => {
    if (!demo || !menuOpen || user.role === 'admin') return
    void api_<{ users: { id: number; name: string; login: string; role: string }[] }>('/api/demo/accounts').then((r) => setAccounts(r.users)).catch(() => setAccounts([]))
  }, [demo, menuOpen, user.role])
  const switchTo = async (id: number) => {
    await sync.pushNow()
    await api_('/api/demo/switch', 'POST', { userId: id })
    forgetCache()
    location.reload()
  }
  const logout = async () => {
    try {
      await api_('/api/logout', 'POST', {})
    } catch {
      /* déjà déconnecté ou hors ligne : on sort quand même */
    }
    forgetCache() // rien ne reste dans ce navigateur
    onLoggedOut()
  }
  // Un clic ailleurs ferme le menu du compte.
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.userMenu')) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menuOpen])
  const openAccount = (p: AccountView) => {
    setAcctPage(p)
    setView('compte')
    setMenuOpen(false)
  }

  // ---- Écrans et univers ----
  const [view, setView] = useState<View>('write')
  const [univType, setUnivType] = useState<EntryType>('personnage')

  // Mon projet est partagé en écriture : quand j'écris, je prends le verrou du
  // chapitre. Si quelqu'un d'autre y écrit, il passe en lecture seule pour moi,
  // et je récupère ses modifications toutes les 15 s.
  const sharedForWrite = shares.some((s) => s.projectId === api.project.id && s.mode === 'write')
  const { holder, typing: lockTyping } = useChapterLock(
    view === 'write' && sharedForWrite ? { ownerId: user.id, projectId: api.project.id, chapterId: api.chapter.id } : null,
  )
  const { pullNow } = sync
  useEffect(() => {
    if (!sharedForWrite) return
    const id = setInterval(() => void pullNow(), 15_000)
    return () => clearInterval(id)
  }, [sharedForWrite, pullNow])
  const [univSelected, setUnivSelected] = useState<string | null>(null)
  const [side, setSide] = useState<Side>(null)
  const [search, setSearch] = useState<SearchState>(EMPTY_SEARCH)
  // Demande de sélection dans le texte (clic sur un résultat de recherche)
  const [selectRequest, setSelectRequest] = useState<{ chapterId: string; start: number; end: number; key: number } | null>(null)
  // Une fois le chapitre changé, la demande a servi : on l'oublie, pour ne pas
  // resélectionner ce passage quand tu reviendras plus tard sur ce chapitre.
  useEffect(() => setSelectRequest(null), [api.chapter.id])
  const [drawerEntry, setDrawerEntry] = useState<string | null>(null)

  // Les noms des fiches reconnus dans le chapitre en cours
  const findNames = useMemo(() => makeNameFinder(api.universe.entries), [api.universe.entries])
  const nameMatches = useMemo(() => findNames(api.chapter.content), [findNames, api.chapter.content])
  const nameCounts = useMemo(() => countNames(nameMatches), [nameMatches])
  // ---- Notes en marge, relecture, idées, « @ » ----
  const sheetRef = useRef<HTMLDivElement>(null)
  const selection = useRef({ start: 0, end: 0 }) // la dernière sélection dans le texte
  const [hasSelection, setHasSelection] = useState(false)
  const [activeNote, setActiveNote] = useState<string | null>(null)
  const [ideasOpen, setIdeasOpen] = useState(false)
  const proofMode = view === 'write' && side === 'relecture'
  const placedNotes = useMemo(() => placeNotes(api.chapter.content, api.chapter.notes), [api.chapter.content, api.chapter.notes])
  // Commentaires des relecteurs sur mon projet (#21) : dans la marge, comme des notes.
  const { comments, reload: reloadComments } = useComments({ ownerId: user.id, projectId: api.project.id })
  const threads = useMemo(() => threadsOf(comments, api.chapter.id), [comments, api.chapter.id])
  const [activeComment, setActiveComment] = useState<number | null>(null)
  const placedComments = useMemo<PlacedNote[]>(
    () =>
      threads
        .filter((th) => !th.root.resolved)
        .map(({ root, replies }) => ({
          note: { id: `c${root.id}`, quote: root.quote, text: replies.length ? `${root.text} (+${replies.length})` : root.text, kind: 'commentaire' as const, pos: root.pos, createdAt: root.createdAt, by: root.authorName },
          range: locateQuote(api.chapter.content, root.quote, root.pos),
        })),
    [threads, api.chapter.content],
  )
  const marginItems = useMemo(() => [...placedNotes, ...placedComments], [placedNotes, placedComments])
  const proofIssues = useMemo(() => (proofMode ? proofread(api.chapter.content) : []), [proofMode, api.chapter.content])
  const mentions = useMemo<Mention[]>(
    () =>
      [...api.universe.entries]
        .sort((a, b) => a.name.localeCompare(b.name, locale()))
        .flatMap((e) => {
          const hint = `${typeInfo(e.type).one} · ${entrySubtitle(e)}`
          const color = typeInfo(e.type).color
          const full = { id: e.id, name: e.name, hint, color, search: [e.name, ...e.aliases].join(' ') }
          // Pour un personnage : le prénom seul est proposé juste après le nom complet
          const f = firstName(e)
          return f ? [full, { ...full, id: e.id + ':prenom', name: f, hint: t('Prénom seul · {name}', { name: e.name }) }] : [full]
        }),
    [api.universe.entries],
  )

  // Crée une note sur le passage sélectionné.
  const createNote = () => {
    const { start, end } = selection.current
    const quote = api.chapter.content.slice(start, end)
    if (!quote.trim()) {
      notify(t('Sélectionne d\'abord un passage du texte.'))
      return
    }
    const id = api.addNote({ quote, text: '', kind: 'note', pos: start })
    setActiveNote(id)
    setSide('notes')
  }
  const pickComment = (id: number) => {
    setActiveComment(id)
    setActiveNote(`c${id}`)
    setSide('commentaires')
    const p = placedComments.find((x) => x.note.id === `c${id}`)
    if (p?.range) setSelectRequest({ ...p.range, chapterId: api.chapter.id, key: Date.now() })
  }
  const createNoteRef = useRef(createNote)
  createNoteRef.current = createNote

  // Clic sur une note : on sélectionne son passage dans le texte.
  const pickNote = (id: string) => {
    if (/^c\d+$/.test(id)) return pickComment(Number(id.slice(1)))
    setActiveNote(id)
    setSide('notes')
    const p = placedNotes.find((x) => x.note.id === id)
    if (p?.range) setSelectRequest({ ...p.range, chapterId: api.chapter.id, key: Date.now() })
  }

  // Les résultats de recherche du chapitre en cours sont surlignés.
  const searchRe = useMemo(() => (side === 'chercher' ? makeSearchRegex(search.query, search) : null), [side, search])
  const extraRanges = useMemo(
    () => [
      ...nameMatches.map((m) => ({ start: m.start, end: m.end, cls: 'nm' })),
      ...findAll(api.chapter.content, searchRe).map((h) => ({ ...h, cls: 'found' })),
      ...marginItems.filter((p) => p.range).map((p) => ({ ...p.range!, cls: `hl k-${p.note.kind}`, tag: `n-${p.note.id}` })),
      ...proofIssues.map((i) => ({ start: i.start, end: i.end, cls: `pr-${i.kind}` })),
    ],
    [nameMatches, searchRe, api.chapter.content, marginItems, proofIssues],
  )

  // Aperçu d'une fiche au survol d'un nom reconnu (fonction en test, #20).
  // Il apparaît après un court arrêt de la souris, jamais pendant la frappe.
  const previewOn = useFlag('apercu-fiches')
  const [hovered, setHovered] = useState<{ entryId: string; x: number; y: number } | null>(null)
  const previewTimer = useRef(0)
  const hoverName = (pos: number | null, x: number, y: number) => {
    window.clearTimeout(previewTimer.current)
    const m = pos === null ? undefined : nameMatches.find((n) => pos >= n.start && pos < n.end)
    if (!m) return setHovered(null)
    if (hovered?.entryId === m.entryId) return
    previewTimer.current = window.setTimeout(() => setHovered({ entryId: m.entryId, x, y }), 350)
  }
  const previewEntry = hovered ? api.universe.entries.find((e) => e.id === hovered.entryId) : undefined

  const openEntryInDrawer = (id: string) => {
    setDrawerEntry(id)
    setSide('fiches')
  }
  const openEntryInPage = (id: string) => {
    const e = api.universe.entries.find((x) => x.id === id)
    if (e) setUnivType(e.type)
    setUnivSelected(id)
    setView('univers')
  }
  const openUniverse = (t: EntryType) => {
    setUnivType(t)
    setUnivSelected(null)
    setView('univers')
  }

  // Petit message en bas de l'écran, qui disparaît après 6 secondes.
  const notify = useCallback((msg: string) => setToast(msg), [])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 6000)
    return () => clearTimeout(id)
  }, [toast])

  // Le thème choisi dans les réglages (suivi sur tous tes appareils)
  useEffect(() => applyTheme(settings.theme), [settings.theme])

  const session = useSession(api.typedSinceOpen, settings.timerMinutes, settings.goal, notify)

  // ---- Versions ----
  // On garde le chapitre courant dans une « ref » : l'intervalle lit
  // toujours la valeur à jour sans devoir être recréé.
  const chapterRef = useRef(api.chapter)
  chapterRef.current = api.chapter
  const snapshot = useCallback((source: 'auto' | 'Ctrl+S') => {
    const c = chapterRef.current
    if (c.content.trim()) void addVersion({ chapterId: c.id, content: c.content, words: countWords(c.content), source })
  }, [])
  // À l'ouverture : ce qui était resté dans ce navigateur part sur le serveur.
  useEffect(() => {
    void flushLocalVersions(new Set(api.lib.projects.flatMap((p) => p.chapters.map((c) => c.id))))
    void flushLocalSounds()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const id = setInterval(() => snapshot('auto'), SNAPSHOT_EVERY_MS)
    return () => clearInterval(id)
  }, [snapshot])

  // ---- Ctrl+S (ou Cmd+S sur Mac) : sauvegarde immédiate + version ----
  const { saveNow } = api
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault() // sinon le navigateur ouvre « Enregistrer la page »
        saveNow()
        snapshot('Ctrl+S')
        notify(t('Enregistré, et version créée.'))
      }
      // Ctrl+K : le carnet d'idées
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIdeasOpen(true)
      }
      // Ctrl+M : une note sur le passage sélectionné
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        createNoteRef.current()
      }
      // Ctrl+P : la palette de commandes (au lieu d'imprimer la page)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
      // Ctrl+F : notre recherche (dans le texte, les projets et les fiches)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setView('write')
        setSide('chercher')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saveNow, snapshot, notify])

  // Échap quitte le mode relecture (au lieu de basculer le mode zen).
  // « capture » : on passe avant l'écouteur du mode zen.
  useEffect(() => {
    if (!proofMode) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ideasOpen) {
        e.preventDefault()
        setSide(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [proofMode, ideasOpen])

  // ---- Fond sonore : il joue pendant que la séance tourne ----
  const [soundName, setSoundName] = useState('')
  useEffect(() => {
    let cancelled = false
    stopAmbience()
    setSoundName('')
    if (session.running && settings.sound.startsWith('file:')) {
      getSound(settings.sound.slice(5)).then((f) => {
        if (cancelled || !f) return
        playFile(f.blob, settings.volume)
        setSoundName(f.name)
      })
    }
    return () => {
      cancelled = true
      stopAmbience()
    }
    // le volume a son propre effet, pour ne pas relancer le son à chaque réglage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.running, settings.sound])
  useEffect(() => setVolume(settings.volume), [settings.volume])
  const ytEmbed = settings.sound === 'youtube' && !insideClaude() ? youtubeEmbed(settings.youtubeUrl) : null

  // ---- Plein écran ----
  useEffect(() => {
    const onFs = () => setIsFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      notify(t('Le plein écran n\'est pas autorisé ici. Essaie la touche F11.'))
    }
  }

  const toggle = (p: PanelName) => setPanel((cur) => (cur === p ? null : p))
  const goalPct = settings.goal > 0 ? Math.min(100, (session.sessionWords / settings.goal) * 100) : 0
  const soundLabel = settings.sound === 'youtube' ? 'YouTube' : soundName

  // Thème : un seul geste pour passer de clair à sombre (et inversement)
  const darkNow = settings.theme === 'sombre' || (settings.theme === 'systeme' && document.documentElement.dataset.theme === 'dark')
  const flipTheme = () => api.setSettings({ theme: darkNow ? 'clair' : 'sombre' })

  // ---- Toutes les commandes, pour la palette (Ctrl+P) ----
  const buildCommands = (): Command[] => {
    const gProj = t('Projet')
    const gGo = t('Aller à')
    const gWrite = t('Écrire')
    const gFiles = t('Fichiers')
    const gView = t('Affichage')
    const write = (s: Side) => () => { setView('write'); setSide(s) }
    const list: Command[] = [
      { id: 'rename', group: gProj, label: t('Renommer le projet'), hint: api.project.name, run: () => { if (window.matchMedia('(max-width: 760px)').matches) setSideOpen(true); setSideRequest({ kind: 'rename', key: Date.now() }) } },
      { id: 'share', group: gProj, label: t('Partager le projet…'), run: () => setShareOpen(true) },
      { id: 'goal', group: gProj, label: t('Objectif du projet…'), run: () => setView('plan') },
      { id: 'newchap', group: gProj, label: t('Nouveau chapitre'), run: () => { api.addChapter(); setView('write') } },
      { id: 'newproj', group: gProj, label: t('Nouveau projet'), run: () => { api.addProject(); setView('write') } },
      { id: 'newex', group: gProj, label: t('Nouvel exercice'), words: 'exercice exercise', run: () => setExDialog('new') },
      { id: 'brief', group: gProj, label: api.project.exercise ? t('Modifier l\'énoncé…') : t('En faire un exercice…'), words: 'exercice enonce brief', run: () => setExDialog(api.project.id) },
      ...(api.project.exercise
        ? [api.project.exercise.done
            ? { id: 'exdone', group: gProj, label: t('Reprendre l\'exercice'), run: () => api.setExerciseDone(api.project.id, false) }
            : { id: 'exdone', group: gProj, label: t('Marquer l\'exercice comme fait'), run: () => api.setExerciseDone(api.project.id, true) }]
        : []),
      { id: 'close', group: gProj, label: t('Archiver ou supprimer le projet…'), run: () => setSideRequest({ kind: 'close', key: Date.now() }) },
      { id: 'v-write', group: gGo, label: t('Écrire'), hint: t('vue'), run: () => setView('write') },
      { id: 'v-plan', group: gGo, label: t('Plan'), hint: t('vue'), run: () => setView('plan') },
      { id: 'v-univ', group: gGo, label: t('Univers'), hint: t('vue'), run: () => setView('univers') },
      { id: 'v-frise', group: gGo, label: t('Chronologie'), hint: t('vue'), run: () => setView('frise') },
      ...api.project.chapters
        .filter((c) => c.id !== api.chapter.id)
        .map((c) => ({ id: `c-${c.id}`, group: gGo, label: t('Chapitre : {name}', { name: c.title }), run: () => { api.selectChapter(c.id); setView('write') } })),
      ...api.lib.projects
        .filter((p) => !p.archived && p.id !== api.project.id)
        .map((p) => ({ id: `p-${p.id}`, group: gGo, label: t('Projet : {name}', { name: p.name }), run: () => { api.selectProject(p.id); setView('write') } })),
      { id: 'account', group: gGo, label: t('Mon compte'), run: () => openAccount('compte') },
      ...(user.role === 'admin' ? [{ id: 'admin', group: gGo, label: t('Administration'), run: () => openAccount('etat') }] : []),
      { id: 'search', group: gWrite, label: t('Chercher et remplacer'), keys: 'Ctrl F', run: write('chercher') },
      { id: 'cards', group: gWrite, label: t('Fiches du chapitre'), run: write('fiches') },
      { id: 'notes', group: gWrite, label: t('Notes en marge'), run: write('notes') },
      { id: 'note', group: gWrite, label: t('Ajouter une note'), hint: t('sur la sélection'), keys: 'Ctrl M', run: () => createNoteRef.current() },
      { id: 'proof', group: gWrite, label: t('Relecture'), run: write('relecture') },
      { id: 'idea', group: gWrite, label: t('Noter une idée'), keys: 'Ctrl K', run: () => setIdeasOpen(true) },
      { id: 'timer', group: gWrite, label: t('Minuteur et objectif'), run: () => setPanel('session') },
      { id: 'version', group: gFiles, label: t('Créer une version'), keys: 'Ctrl S', run: () => { saveNow(); snapshot('Ctrl+S'); notify(t('Enregistré, et version créée.')) } },
      { id: 'versions', group: gFiles, label: t('Versions du chapitre'), run: () => setPanel('versions') },
      { id: 'export', group: gFiles, label: t('Exporter…'), hint: '.docx .pdf .md', run: () => setPanel('export') },
      { id: 'import', group: gFiles, label: t('Importer…'), run: () => setPanel('import') },
      { id: 'theme', group: gView, label: darkNow ? t('Thème clair') : t('Thème sombre'), words: 'theme dark light', run: flipTheme },
      { id: 'settings', group: gView, label: t('Réglages'), run: () => setPanel('settings') },
      { id: 'full', group: gView, label: isFull ? t('Quitter le plein écran') : t('Plein écran'), keys: 'F11', run: () => void toggleFullscreen() },
      { id: 'zen', group: gView, label: t('Mode zen'), hint: t('cache les outils'), keys: t('Échap'), run: () => { setView('write'); setTimeout(enterZen, 0) } },
      { id: 'tour', group: gView, label: t('Revoir le tutoriel'), run: () => { setView('write'); setTourOpen(true) } },
    ]
    return list
  }

  return (
    <div className={`app${zen ? ' zen' : ''}${sideOpen ? ' sideOpen' : ''}`}>
      <Sidebar
        api={api}
        view={view}
        univType={univType}
        onOpenUniverse={(ty) => { openUniverse(ty); setSideOpen(false) }}
        onWrite={() => { setView('write'); setSideOpen(false) }}
        shares={shares}
        withMe={withMe}
        openShared={openShared}
        onShare={() => setShareOpen(true)}
        onOpenShared={(s) => { setOpenShared(`${s.ownerId}/${s.projectId}`); setView('partage'); setSideOpen(false) }}
        onGoal={() => { setView('plan'); setSideOpen(false) }}
        request={sideRequest}
        onNewExercise={() => { setExDialog('new'); setSideOpen(false) }}
        onEditExercise={(id) => { setExDialog(id); setSideOpen(false) }}
        version={version}
        commit={commit}
        newVersion={newVersion}
        onNewVersion={() => { openAccount('etat'); setSideOpen(false) }}
      />
      {sideOpen && <div className="sideShade" onClick={() => setSideOpen(false)} />}
      {demo && (
        <div className="demoBadge" role="status" title={t('Instance de test : tout visiteur est connecté automatiquement. Ne pas y mettre de vrais textes.')}>
          {preview ? t('Aperçu · mode démo') : t('Bêta · mode démo')}{version && <span className="demoVersion"> · v{version}{commit && ` (${commit})`}</span>}
        </div>
      )}
      <main className="main">
        <header className="top">
          <button className="mobileOnly burger" aria-label={t('Chapitres et projets')} aria-expanded={sideOpen} onClick={() => setSideOpen((o) => !o)}>☰</button>
          <span className="brand"><Logo /><span>Lookout</span></span>
          <span className="spacer" />
          <button className="mobileOnly toolsToggle" aria-expanded={toolsOpen} onClick={() => setToolsOpen((o) => !o)}>{t('Outils')} ▾</button>
          <nav
            className={`tools${toolsOpen ? ' open' : ''}`}
            aria-label={t('Outils')}
            // Petit écran : un choix dans le menu des outils le referme.
            onClick={(e) => {
              const b = (e.target as HTMLElement).closest('button')
              if (b && !b.classList.contains('me') && !b.hasAttribute('aria-haspopup')) setToolsOpen(false)
            }}
          >
            {/* 1. Les grands écrans, en onglets */}
            <span className="views" role="group" aria-label={t('Vues')}>
              <button aria-pressed={view === 'write'} onClick={() => setView('write')}>{t('Écrire')}</button>
              <button aria-pressed={view === 'plan'} onClick={() => setView('plan')} data-tour="plan">{t('Plan')}</button>
              <button aria-pressed={view === 'univers'} onClick={() => setView('univers')}>{t('Univers')}</button>
              <button aria-pressed={view === 'frise'} onClick={() => setView('frise')}>{t('Chronologie')}</button>
            </span>
            {/* 2. Les panneaux d'écriture, en icônes */}
            {view === 'write' && (
              <span className="panes" role="group" aria-label={t('Panneaux d\'écriture')}>
                <button className="ico" aria-pressed={side === 'fiches'} onClick={() => setSide((s) => (s === 'fiches' ? null : 'fiches'))} title={t('Fiches')} aria-label={t('Fiches')}>
                  <IconCards /><span className="icoLbl">{t('Fiches')}</span>
                </button>
                <button className="ico" aria-pressed={side === 'chercher'} onClick={() => setSide((s) => (s === 'chercher' ? null : 'chercher'))} title={`${t('Chercher')} · Ctrl+F`} aria-label={t('Chercher')}>
                  <IconSearch /><span className="icoLbl">{t('Chercher')}</span>
                </button>
                <button className="ico" data-tour="notes" aria-pressed={side === 'notes'} onClick={() => setSide((s) => (s === 'notes' ? null : 'notes'))} title={`${t('Notes')} · ${t('Ctrl+M sur un passage sélectionné')}`} aria-label={t('Notes')}>
                  <IconNote /><span className="icoLbl">{t('Notes')}</span>
                  {api.chapter.notes.length > 0 && <span className="count">{api.chapter.notes.length}</span>}
                </button>
                <button className="ico" aria-pressed={side === 'relecture'} onClick={() => setSide((s) => (s === 'relecture' ? null : 'relecture'))} title={t('Relecture')} aria-label={t('Relecture')}>
                  <IconCheck /><span className="icoLbl">{t('Relecture')}</span>
                </button>
              </span>
            )}
            <span className="sep" />
            {/* 3. Tout le reste : la palette, le menu « ⋯ », le compte */}
            <button className="cmdBtn" onClick={() => setPaletteOpen(true)} title={t('Toutes les commandes')}>
              <IconSearch size={16} /> <span className="cmdLbl">{t('Commandes')}</span> <kbd>Ctrl P</kbd>
            </button>
            <PopMenu
              label={t('Plus d\'outils')}
              items={[
                { label: t('Idées'), keys: 'Ctrl K', onClick: () => setIdeasOpen(true) },
                { label: t('Versions du chapitre'), onClick: () => toggle('versions') },
                ...(comments.length ? [{ label: t('Commentaires des relecteurs'), onClick: () => setSide((s) => (s === 'commentaires' ? null : 'commentaires')) }] : []),
                { label: t('Importer…'), onClick: () => toggle('import') },
                { label: t('Exporter…'), onClick: () => toggle('export') },
                'sep',
                { label: darkNow ? t('Thème clair') : t('Thème sombre'), onClick: flipTheme },
                { label: t('Réglages'), onClick: () => toggle('settings') },
                { label: isFull ? t('Quitter le plein écran') : t('Plein écran'), keys: 'F11', onClick: toggleFullscreen },
              ]}
            />
            <span className="userMenu">
              <button className="me" data-tour="me" aria-expanded={menuOpen} onClick={() => { setMenuOpen((o) => !o); setLogoutWarn(false) }}>
                <span className="avatar">{(user.name[0] ?? '?').toUpperCase()}</span>
                <span className="meName">{user.name}</span> ▾
              </button>
              {menuOpen && (
                <div className="menu" role="menu">
                  <div className="menuHead"><b>{user.name}</b><span className="small">{user.role === 'admin' ? t('Administrateur') : t('Auteur')}</span></div>
                  <button role="menuitem" onClick={() => openAccount('compte')}>{t('Mon compte')}</button>
                  <button role="menuitem" onClick={() => { setMenuOpen(false); setView('write'); setTourOpen(true) }}>{t('Revoir le tutoriel')}</button>
                  {user.role === 'admin' && <button role="menuitem" onClick={() => openAccount('etat')}>{t('Administration')}</button>}
                  {/* Un admin change de compte dans Administration > Comptes ; les autres comptes reviennent d'ici. */}
                  {demo && user.role !== 'admin' && accounts.filter((a) => a.id !== user.id && a.role === 'admin').map((a) => (
                    <button key={a.id} role="menuitem" onClick={() => void switchTo(a.id)}>{t('Passer sur le compte de {name}', { name: a.name })}</button>
                  ))}
                  {logoutWarn ? (
                    <>
                      <p className="small">{t('Des modifications ne sont pas encore arrivées sur le serveur. En te déconnectant maintenant, tu les perds.')}</p>
                      <button role="menuitem" className="danger" onClick={logout}>{t('Se déconnecter quand même')}</button>
                    </>
                  ) : (
                    <button role="menuitem" onClick={() => void sync.pushNow().then((sent) => (sent ? logout() : setLogoutWarn(true)))}>{t('Se déconnecter')}</button>
                  )}
                </div>
              )}
            </span>
          </nav>
        </header>

        {view === 'write' && (
          <div className={`body${side ? ' withDrawer' : ''}`}>
            {/* key : quand on change de chapitre (ou qu'on restaure), l'éditeur repart de zéro */}
            {holder && (
              <p className="sharedBar ro lockBar" role="status">
                {t('{name} écrit dans ce chapitre en ce moment : il est en lecture seule pour toi.', { name: holder })}
              </p>
            )}
            <Editor
              key={api.chapter.id + (holder ? ':ro' : '')}
              readOnly={Boolean(holder)}
              content={api.chapter.content}
              focus={settings.focus}
              typewriter={settings.typewriter}
              onChange={(v) => {
                if (sharedForWrite) lockTyping()
                api.updateContent(v)
              }}
              onTyping={() => {
                enterZen()
                setPanel(null)
                window.clearTimeout(previewTimer.current)
                setHovered(null) // l'aperçu ne gêne jamais la frappe
              }}
              extraRanges={extraRanges}
              selectRequest={selectRequest?.chapterId === api.chapter.id ? selectRequest : null}
              noDim={proofMode}
              mentions={mentions}
              creatable={types().map((x) => ({ type: x.type, label: x.one, color: x.color }))}
              onCreateEntry={(type, name) => {
                api.addEntry(type as EntryType, name)
                notify(t('Fiche « {name} » créée. Tu pourras la remplir dans Univers.', { name }))
              }}
              sheetRef={sheetRef}
              header={api.project.exercise && (
                <BriefCard
                  key={api.project.id}
                  project={api.project}
                  onToggle={(c) => api.toggleConstraint(api.project.id, c)}
                  onEdit={() => setExDialog(api.project.id)}
                />
              )}
              onSelectionChange={(start, end) => {
                selection.current = { start, end }
                setHasSelection(end > start)
              }}
              onHover={previewOn ? hoverName : undefined}
              onCtrlClick={(pos) => {
                const m = nameMatches.find((x) => pos >= x.start && pos <= x.end)
                if (m) openEntryInDrawer(m.entryId)
              }}
            >
              {previewEntry && hovered && <EntryPreview entry={previewEntry} x={hovered.x} y={hovered.y} />}
              <MarginNotes placed={marginItems} sheetRef={sheetRef} content={api.chapter.content} activeId={activeNote} onPick={pickNote} />
            </Editor>
            {side === 'commentaires' && (
              <CommentsPanel
                ownerId={user.id}
                projectId={api.project.id}
                chapterId={api.chapter.id}
                meId={user.id}
                isOwner
                threads={threads}
                activeId={activeComment}
                selection={hasSelection ? { quote: api.chapter.content.slice(selection.current.start, selection.current.end).slice(0, 500), pos: selection.current.start } : null}
                onPick={pickComment}
                onChanged={() => void reloadComments()}
                onClose={() => setSide(null)}
              />
            )}
            {side === 'notes' && (
              <NotesPanel
                api={api}
                placed={placedNotes}
                activeId={activeNote}
                canCreate={hasSelection}
                onCreate={createNote}
                onPick={pickNote}
                onClose={() => setSide(null)}
              />
            )}
            {proofMode && (
              <ProofPanel
                text={api.chapter.content}
                issues={proofIssues}
                onGoto={(i) => setSelectRequest({ start: i.start, end: i.end, chapterId: api.chapter.id, key: Date.now() })}
                onClose={() => setSide(null)}
              />
            )}
            {side === 'chercher' && (
              <SearchPanel
                api={api}
                search={search}
                onChange={setSearch}
                onGoto={(p, c, hit) => {
                  api.openChapter(p, c)
                  setSelectRequest({ ...hit, chapterId: c, key: Date.now() })
                }}
                onOpenEntry={openEntryInPage}
                onDone={notify}
                onClose={() => setSide(null)}
              />
            )}
            {side === 'fiches' && (
              <EntryDrawer
                api={api}
                entryId={drawerEntry}
                counts={nameCounts}
                onOpen={setDrawerEntry}
                onEdit={openEntryInPage}
                onClose={() => setSide(null)}
              />
            )}
          </div>
        )}
        {view === 'plan' && <PlanPage api={api} onOpen={(id) => { api.selectChapter(id); setView('write') }} />}
        {view === 'frise' && (
          <TimelinePage
            api={api}
            onOpenEntry={openEntryInPage}
            onAdd={() => {
              setUnivType('evenement')
              setUnivSelected(api.addEntry('evenement', t('Nouvel événement')))
              setView('univers')
            }}
          />
        )}
        {view === 'compte' && (
          <AccountPages
            user={user}
            page={acctPage}
            onPage={setAcctPage}
            onUserChange={onUserChange}
            onImported={() => void sync.pullNow()}
            notify={notify}
            onUpdate={syncNewVersion}
            onSwitch={demo ? (id) => void switchTo(id) : undefined}
          />
        )}
        {view === 'partage' && openShared && (
          <SharedPage
            key={openShared}
            ownerId={Number(openShared.split('/')[0])}
            projectId={openShared.slice(openShared.indexOf('/') + 1)}
            meId={user.id}
            focus={settings.focus}
            typewriter={settings.typewriter}
            onTyping={() => { enterZen(); setPanel(null) }}
          />
        )}
        {view === 'univers' && (
          <UniversePage
            api={api}
            type={univType}
            onType={(t) => { setUnivType(t); setUnivSelected(null) }}
            selectedId={univSelected}
            onSelect={setUnivSelected}
            onOpenChapter={(p, c) => { api.openChapter(p, c); setView('write') }}
          />
        )}

        <footer className="bot">
          <span data-tour="save"><SaveLabel status={sync.status} at={sync.syncedAt} pending={api.saveState === 'pending'} /></span>
          <span className="words">{api.chapter.title} · {countWords(api.chapter.content).toLocaleString(locale())} {t('mots · +')}{api.wordsToday.toLocaleString(locale())} {t('aujourd\'hui')}</span>
          <span className="spacer" />
          {/* Le minuteur et l'objectif de la séance, dans un seul petit bloc */}
          <button className={`clockBtn${session.running ? ' run' : ''}`} onClick={() => toggle('session')} title={t('Minuteur et objectif')}>
            <IconClock /> {formatClock(session.seconds)}{session.running ? '' : t(' (en pause)')}{session.running && soundLabel ? ` · ${soundLabel}` : ''}
            {settings.goal > 0 && (
              <span className="goal">
                <i><b style={{ width: `${goalPct}%` }} /></i>
                {session.sessionWords} / {settings.goal} {t('mots')}
              </span>
            )}
          </button>
        </footer>

        {panel === 'export' && <ExportPanel api={api} />}
        {panel === 'import' && <ImportPanel api={api} onDone={() => setPanel(null)} />}
        {panel === 'versions' && <VersionsPanel api={api} />}
        {panel === 'session' && <SessionPanel api={api} session={session} />}
        {panel === 'settings' && <SettingsPanel api={api} />}
      </main>
      {shareOpen && <ShareDialog project={api.project} onClose={() => setShareOpen(false)} onChanged={loadShares} />}
      {showNews && <WhatsNew version={version} onClose={closeNews} />}
      {tourOpen && <Tour admin={user.role === 'admin'} onClose={closeTour} />}
      {exDialog && (
        <ExerciseDialog
          project={exDialog === 'new' ? undefined : api.lib.projects.find((p) => p.id === exDialog)}
          onCancel={() => setExDialog(null)}
          onSave={(f) => {
            if (exDialog === 'new') api.addExercise(f)
            else api.setExercise(exDialog, f)
            setExDialog(null)
            setView('write')
          }}
        />
      )}
      {paletteOpen && <CommandPalette commands={buildCommands()} onClose={() => setPaletteOpen(false)} />}
      {ideasOpen && <IdeasOverlay api={api} onClose={() => setIdeasOpen(false)} onDone={notify} />}
      {toast && <div className="toast" role="status">{toast}</div>}
      {/* Lecteur YouTube : seulement pendant la séance, hors claude.ai */}
      {session.running && ytEmbed && (
        <iframe className="ytPlayer" src={ytEmbed} title={t('Playlist YouTube')} allow="autoplay; encrypted-media" />
      )}
      <div className="hint">{t('Bouge la souris ou appuie sur Échap pour retrouver les outils')}</div>
    </div>
  )
}

// Où en sont tes textes : enregistrés sur le serveur, en cours d'envoi, ou hors ligne.
function SaveLabel({ status, at, pending }: { status: SyncStatus; at: Date | null; pending: boolean }) {
  const time = at?.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  if (status === 'offline')
    return <span className="saved error"><b>●</b> {t('Serveur injoignable : tes textes restent dans ce navigateur et partiront à son retour')}</span>
  if (status === 'syncing' || pending) return <span className="saved pending"><b>●</b> {t('Enregistrement…')}</span>
  return <span className="saved"><b>●</b> {t('Enregistré sur le serveur')}{time ? t(' à {time}', { time }) : ''}</span>
}
