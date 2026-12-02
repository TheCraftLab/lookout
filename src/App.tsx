// Le composant principal : il assemble toutes les pièces.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLibrary } from './hooks/useLibrary'
import { useZen } from './hooks/useZen'
import { useSync, type SyncStatus } from './hooks/useSync'
import { AccountPages, type AccountView } from './components/AccountPages'
import { api as api_, type User } from './lib/api'
import { forgetCache } from './lib/storage'
import type { Boot } from './Root'
import { formatClock, useSession } from './hooks/useSession'
import { Editor } from './components/Editor'
import { Sidebar } from './components/Sidebar'
import { UniversePage } from './components/UniversePage'
import { EntryDrawer } from './components/EntryDrawer'
import { EMPTY_SEARCH, SearchPanel, type SearchState } from './components/SearchPanel'
import { PlanPage } from './components/PlanPage'
import { TimelinePage } from './components/TimelinePage'
import { findAll, makeSearchRegex } from './lib/search'
import { MarginNotes, NotesPanel, placeNotes } from './components/Notes'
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
type Side = 'fiches' | 'chercher' | 'notes' | 'relecture' | null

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
  useEffect(() => {
    void api_<{ version: string }>('/api/health').then((h) => setVersion(h.version), () => {})
  }, [])
  const [newsClosed, setNewsClosed] = useState(false)
  const showNews = !tourOpen && !newsClosed && version !== '' && user.seenVersion !== version && hasNews(version)
  const closeNews = () => {
    setNewsClosed(true)
    void api_<{ user: User }>('/api/me', 'PATCH', { seenVersion: true }).then((r) => onUserChange(r.user), () => {})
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
  const createNoteRef = useRef(createNote)
  createNoteRef.current = createNote

  // Clic sur une note : on sélectionne son passage dans le texte.
  const pickNote = (id: string) => {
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
      ...placedNotes.filter((p) => p.range).map((p) => ({ ...p.range!, cls: `hl k-${p.note.kind}`, tag: `n-${p.note.id}` })),
      ...proofIssues.map((i) => ({ start: i.start, end: i.end, cls: `pr-${i.kind}` })),
    ],
    [nameMatches, searchRe, api.chapter.content, placedNotes, proofIssues],
  )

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
    void flushLocalVersions()
    void flushLocalSounds()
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
      />
      {sideOpen && <div className="sideShade" onClick={() => setSideOpen(false)} />}
      <main className="main">
        <header className="top">
          <button className="mobileOnly burger" aria-label={t('Chapitres et projets')} aria-expanded={sideOpen} onClick={() => setSideOpen((o) => !o)}>☰</button>
          <span data-tour="save"><SaveLabel status={sync.status} at={sync.syncedAt} pending={api.saveState === 'pending'} /></span>
          <button className="mobileOnly toolsToggle" aria-expanded={toolsOpen} onClick={() => setToolsOpen((o) => !o)}>{t('Outils')} ▾</button>
          <nav
            className={`tools${toolsOpen ? ' open' : ''}`}
            // Petit écran : un choix dans le menu des outils le referme.
            onClick={(e) => {
              const b = (e.target as HTMLElement).closest('button')
              if (b && !b.classList.contains('me')) setToolsOpen(false)
            }}
          >
            <button aria-pressed={view === 'write'} onClick={() => setView('write')}>{t('Écrire')}</button>
            <button aria-pressed={view === 'plan'} onClick={() => setView('plan')} data-tour="plan">{t('Plan')}</button>
            <button aria-pressed={view === 'univers'} onClick={() => setView('univers')}>{t('Univers')}</button>
            <button aria-pressed={view === 'frise'} onClick={() => setView('frise')}>{t('Chronologie')}</button>
            {view === 'write' && (
              <>
                <span className="sep" />
                <button aria-pressed={side === 'fiches'} onClick={() => setSide((s) => (s === 'fiches' ? null : 'fiches'))}>{t('Fiches')}</button>
                <button aria-pressed={side === 'chercher'} onClick={() => setSide((s) => (s === 'chercher' ? null : 'chercher'))} title="Ctrl+F">{t('Chercher')}</button>
                <button data-tour="notes" aria-pressed={side === 'notes'} onClick={() => setSide((s) => (s === 'notes' ? null : 'notes'))} title={t('Ctrl+M sur un passage sélectionné')}>
                  {t('Notes')}{api.chapter.notes.length > 0 ? ` (${api.chapter.notes.length})` : ''}
                </button>
                <button aria-pressed={side === 'relecture'} onClick={() => setSide((s) => (s === 'relecture' ? null : 'relecture'))}>{t('Relecture')}</button>
              </>
            )}
            <span className="sep" />
            <button aria-pressed={ideasOpen} onClick={() => setIdeasOpen(true)} title="Ctrl+K">{t('Idées')}</button>
            <button aria-pressed={panel === 'import'} onClick={() => toggle('import')}>{t('Importer')}</button>
            <button aria-pressed={panel === 'export'} onClick={() => toggle('export')}>{t('Exporter')}</button>
            <button aria-pressed={panel === 'versions'} onClick={() => toggle('versions')}>{t('Versions')}</button>
            <button aria-pressed={panel === 'session'} onClick={() => toggle('session')}>{t('Minuteur')}</button>
            <button aria-pressed={panel === 'settings'} onClick={() => toggle('settings')}>{t('Réglages')}</button>
            <button onClick={toggleFullscreen}>{isFull ? t('Quitter le plein écran') : t('Plein écran')}</button>
            <span className="userMenu">
              <button className="me" data-tour="me" aria-expanded={menuOpen} onClick={() => { setMenuOpen((o) => !o); setLogoutWarn(false) }}>
                <span className="avatar">{(user.name[0] ?? '?').toUpperCase()}</span>
                {user.name} ▾
              </button>
              {menuOpen && (
                <div className="menu" role="menu">
                  <div className="menuHead"><b>{user.name}</b><span className="small">{user.role === 'admin' ? t('Administrateur') : t('Auteur')}</span></div>
                  <button role="menuitem" onClick={() => openAccount('compte')}>{t('Mon compte')}</button>
                  <button role="menuitem" onClick={() => { setMenuOpen(false); setView('write'); setTourOpen(true) }}>{t('Revoir le tutoriel')}</button>
                  {user.role === 'admin' && <button role="menuitem" onClick={() => openAccount('comptes')}>{t('Administration')}</button>}
                  {logoutWarn ? (
                    <>
                      <p className="small">{t('Des modifications ne sont pas encore arrivées sur le serveur. En te déconnectant maintenant, tu les perds.')}</p>
                      <button role="menuitem" className="danger" onClick={logout}>{t('Se déconnecter quand même')}</button>
                    </>
                  ) : (
                    <button role="menuitem" onClick={() => (sync.status === 'synced' ? void logout() : setLogoutWarn(true))}>{t('Se déconnecter')}</button>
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
              onSelectionChange={(start, end) => {
                selection.current = { start, end }
                setHasSelection(end > start)
              }}
              onCtrlClick={(pos) => {
                const m = nameMatches.find((x) => pos >= x.start && pos <= x.end)
                if (m) openEntryInDrawer(m.entryId)
              }}
            >
              <MarginNotes placed={placedNotes} sheetRef={sheetRef} content={api.chapter.content} activeId={activeNote} onPick={pickNote} />
            </Editor>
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
          />
        )}
        {view === 'partage' && openShared && (
          <SharedPage
            key={openShared}
            ownerId={Number(openShared.split('/')[0])}
            projectId={openShared.slice(openShared.indexOf('/') + 1)}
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
          <span>{api.chapter.title} · {countWords(api.chapter.content).toLocaleString(locale())} {t('mots · +')}{api.wordsToday.toLocaleString(locale())} {t('aujourd\'hui')}</span>
          {settings.goal > 0 && (
            <span className="goal">
              {t('Séance')} {session.sessionWords} / {settings.goal}
              <i><b style={{ width: `${goalPct}%` }} /></i>
            </span>
          )}
          <button className={`clockBtn${session.running ? ' run' : ''}`} onClick={() => toggle('session')}>
            ⏱ {formatClock(session.seconds)}{session.running ? '' : t(' (en pause)')}{session.running && soundLabel ? ` · ${soundLabel}` : ''}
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
      {ideasOpen && <IdeasOverlay api={api} onClose={() => setIdeasOpen(false)} onDone={notify} />}
      {toast && <div className="toast" role="status">{toast}</div>}
      {/* Lecteur YouTube : seulement pendant la séance, hors claude.ai */}
      {session.running && ytEmbed && (
        <iframe className="ytPlayer" src={ytEmbed} title={t('Playlist YouTube')} allow="autoplay; encrypted-media" />
      )}
      <div className="hint">{t('Bouge la souris pour afficher les outils · Échap')}</div>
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
