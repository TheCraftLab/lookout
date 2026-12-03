// La colonne de gauche : projet en cours, chapitres, autres projets.
// Chaque section se replie ; la colonne se souvient de ce qui est replié.

import { useEffect, useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { countWords } from '../lib/text'
import { types } from '../lib/universe'
import type { ChapterStatus, EntryType } from '../types'
import type { View } from '../App'
import { locale, t } from '../lib/i18n'
import { STATUSES } from './PlanPage'

import { CloseProjectDialog } from './CloseProjectDialog'
import type { MyShare, SharedWithMe } from '../lib/shares'
import { PopMenu } from './PopMenu'
import { IconPencil } from './Icons'
import { daysLabel, exerciseProgress } from '../lib/exercise'

// Le statut d'un chapitre (#23), en clair pour la pastille.
const statusLabel = (s: ChapterStatus) => t(STATUSES.find((x) => x.id === s)?.label ?? 'Brouillon')

// Une demande qui vient d'ailleurs (la palette de commandes) : renommer ou
// fermer le projet ouvert. « key » change à chaque demande.
export type SideRequest = { kind: 'rename' | 'close'; key: number } | null

type Section = 'chapitres' | 'exercices' | 'projets' | 'partages' | 'univers'
const FOLD_KEY = 'lookout.folded'
function readFolded(): Section[] {
  try {
    return JSON.parse(localStorage.getItem(FOLD_KEY) ?? '[]')
  } catch {
    return []
  }
}

type Props = {
  api: LibraryApi
  view: View
  univType: EntryType
  onOpenUniverse: (t: EntryType) => void
  onWrite: () => void
  shares: MyShare[] // les projets que je partage
  withMe: SharedWithMe[] // les projets qu'on partage avec moi
  openShared: string | null // « ownerId/projectId » du projet partagé ouvert
  onShare: () => void
  onOpenShared: (s: SharedWithMe) => void
  onGoal: () => void // ouvre le Plan, où se règle l'objectif du projet
  request: SideRequest
  onNewExercise: () => void
  onEditExercise: (projectId: string) => void // modifier l'énoncé (ou faire d'un projet un exercice)
  version?: string // version de Lookout, affichée en bas de la colonne
  commit?: string
  newVersion?: string // admin : une version plus récente est publiée (#30)
  onNewVersion?: () => void
}

export function Sidebar({ api, view, univType, onOpenUniverse, onWrite, shares, withMe, openShared, onShare, onOpenShared, onGoal, request, onNewExercise, onEditExercise, version, commit, newVersion, onNewVersion }: Props) {
  const { lib, project, chapter } = api
  const [editing, setEditing] = useState<string | null>(null) // id en cours de renommage
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [closing, setClosing] = useState<string | null>(null) // projet dont on ouvre la fenêtre « Fermer »
  const [showArchived, setShowArchived] = useState(false)
  const archived = lib.projects.filter((p) => p.archived)
  const closingProject = lib.projects.find((p) => p.id === closing)

  const projectWords = project.chapters.reduce((s, c) => s + countWords(c.content), 0)

  // La palette de commandes demande de renommer ou de fermer le projet ouvert.
  useEffect(() => {
    if (!request) return
    if (request.kind === 'rename') setEditing(project.id)
    else setClosing(project.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])

  // Sections repliées (gardées dans ce navigateur)
  const [folded, setFolded] = useState<Section[]>(readFolded)
  const toggle = (s: Section) =>
    setFolded((f) => {
      const next = f.includes(s) ? f.filter((x) => x !== s) : [...f, s]
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify(next))
      } catch {
        /* navigateur privé : tant pis, on ne s'en souviendra pas */
      }
      return next
    })
  const isOpen = (s: Section) => !folded.includes(s)
  const head = (s: Section, label: string, count: number, tour?: string) => (
    <h3 data-tour={tour}>
      <button className="secBtn" aria-expanded={isOpen(s)} onClick={() => toggle(s)}>
        <span className="arrow" aria-hidden="true">{isOpen(s) ? '▾' : '▸'}</span>
        <span className="secName">{label}</span>
        <span className="n">{count}</span>
      </button>
    </h3>
  )
  const shared = shares.some((s) => s.projectId === project.id)
  // Les actions d'un projet, dans son menu « ⋯ »
  const projectItems = (id: string) => {
    const ex = lib.projects.find((p) => p.id === id)?.exercise
    return [
    { label: t('Renommer'), onClick: () => setEditing(id) },
    ...(ex
      ? [
          { label: t('Modifier l\'énoncé…'), onClick: () => onEditExercise(id) },
          ex.done
            ? { label: t('Reprendre l\'exercice'), onClick: () => api.setExerciseDone(id, false) }
            : { label: t('Marquer l\'exercice comme fait'), onClick: () => api.setExerciseDone(id, true) },
        ]
      : id === project.id
        ? [{ label: t('En faire un exercice…'), onClick: () => onEditExercise(id) }]
        : []),
    ...(id === project.id
      ? [
          { label: t('Partager…'), onClick: onShare },
          { label: t('Objectif du projet…'), onClick: onGoal },
        ]
      : []),
    'sep' as const,
    { label: t('Archiver'), onClick: () => api.archiveProject(id, true) },
    { label: t('Supprimer…'), onClick: () => setClosing(id), danger: true },
  ]
  }
  const exercises = lib.projects
    .filter((p) => p.exercise && !p.archived)
    .sort((a, b) => Number(a.exercise!.done) - Number(b.exercise!.done))
  const plainProjects = lib.projects.filter((p) => !p.archived && !p.exercise)

  return (
    <aside className="side" data-tour="side">
      <div className="projHead">
        <div className="projName">
          {editing === project.id ? (
            <InlineInput value={project.name} onDone={(v) => { api.renameProject(project.id, v); setEditing(null) }} />
          ) : (
            <p className="proj" title={`${project.name} · ${t('Double-clic pour renommer')}`} onDoubleClick={() => setEditing(project.id)}>
              {project.name}
            </p>
          )}
          <p className="meta">
            {projectWords.toLocaleString(locale())} {t('mots')} ·{' '}
            <button className="linkBtn" onClick={onShare}>{shared ? t('Partagé') : t('Partager')}</button>
          </p>
        </div>
        {editing !== project.id && (
          <button className="ico sm" aria-label={t('Renommer le projet')} title={t('Renommer le projet')} onClick={() => setEditing(project.id)}>
            <IconPencil />
          </button>
        )}
        <PopMenu label={t('Actions du projet')} className="sm" align="left" items={projectItems(project.id)} />
      </div>

      {head('chapitres', t('Chapitres'), project.chapters.length)}
      {isOpen('chapitres') && (<>
      <ul className="chapters">
        {project.chapters.map((c, i) => (
          <li key={c.id} className={c.id === chapter.id ? 'on' : ''}>
            {editing === c.id ? (
              <InlineInput value={c.title} onDone={(v) => { api.renameChapter(c.id, v); setEditing(null) }} />
            ) : (
              <button className="chap" onClick={() => { api.selectChapter(c.id); onWrite() }} onDoubleClick={() => setEditing(c.id)} title={t('Double-clic pour renommer')}>
                <span className="chapName"><i className={`stDot st-${c.status}`} title={statusLabel(c.status)} aria-label={statusLabel(c.status)} role="img" />{c.title}</span>
                <span className="n">{countWords(c.content).toLocaleString(locale())}</span>
              </button>
            )}
            {c.id === chapter.id && editing !== c.id && (
              <div className="chapActions">
                <select className="stSelect" value={c.status} aria-label={t('Statut')} onChange={(e) => api.updateChapterMeta(c.id, { status: e.target.value as ChapterStatus })}>
                  {STATUSES.map((st) => <option key={st.id} value={st.id}>{t(st.label)}</option>)}
                </select>
                <button onClick={() => setEditing(c.id)}>{t('Renommer')}</button>
                <button disabled={i === 0} onClick={() => api.moveChapter(c.id, -1)} aria-label={t('Monter')}>↑</button>
                <button disabled={i === project.chapters.length - 1} onClick={() => api.moveChapter(c.id, 1)} aria-label={t('Descendre')}>↓</button>
                {project.chapters.length > 1 &&
                  (confirmDelete === c.id ? (
                    <button className="danger" onClick={() => { api.deleteChapter(c.id); setConfirmDelete(null) }}>{t('Confirmer')}</button>
                  ) : (
                    <button onClick={() => setConfirmDelete(c.id)}>{t('Supprimer')}</button>
                  ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      <button className="add" onClick={api.addChapter}>{t('+ Nouveau chapitre')}</button>
      </>)}

      {head('exercices', t('Exercices'), exercises.length)}
      {isOpen('exercices') && (<>
      <ul className="chapters exercises">
        {exercises.map((p) => {
          const pr = exerciseProgress(p)
          const done = p.exercise!.done
          return (
            <li key={p.id} className={`withClose${p.id === project.id ? ' on' : ''}${done ? ' exDone' : ''}`}>
              {editing === p.id && p.id !== project.id ? (
                <InlineInput value={p.name} onDone={(v) => { api.renameProject(p.id, v); setEditing(null) }} />
              ) : (
                <>
                  <button className="chap exItem" onClick={() => { api.selectProject(p.id); onWrite() }}>
                    <span className="exLine">
                      <span>{p.name}</span>
                      <span className={`n${done ? ' ok' : ''}`}>{done ? t('✓ fait') : daysLabel(pr.daysLeft)}</span>
                    </span>
                    {!done && pr.goal > 0 && <i className="exBar" title={`${pr.words} / ${pr.goal}`}><b style={{ width: `${pr.pct}%` }} /></i>}
                  </button>
                  <PopMenu label={t('Actions du projet {name}', { name: p.name })} className="sm rowMenu" items={projectItems(p.id)} />
                </>
              )}
            </li>
          )
        })}
      </ul>
      <button className="add" onClick={onNewExercise}>{t('+ Nouvel exercice')}</button>
      </>)}

      {head('projets', t('Projets'), plainProjects.length)}
      {isOpen('projets') && (<>
      <ul className="chapters">
        {plainProjects.map((p) => (
          <li key={p.id} className={`withClose${p.id === project.id ? ' on' : ''}`}>
            {editing === p.id && p.id !== project.id ? (
              <InlineInput value={p.name} onDone={(v) => { api.renameProject(p.id, v); setEditing(null) }} />
            ) : (
              <>
                <button className="chap" onClick={() => { api.selectProject(p.id); onWrite() }} onDoubleClick={() => setEditing(p.id)} title={t('Double-clic pour renommer')}>
                  <span>
                    {p.name}
                    {shares.some((s) => s.projectId === p.id) && <span className="sharedIcon" title={t('Projet partagé')}>⇄</span>}
                  </span>
                  <span className="n">{p.chapters.length} {t('chap.')}</span>
                </button>
                <PopMenu label={t('Actions du projet {name}', { name: p.name })} className="sm rowMenu" items={projectItems(p.id)} />
              </>
            )}
          </li>
        ))}
      </ul>
      <button className="add" onClick={() => api.addProject()}>{t('+ Nouveau projet')}</button>
      {archived.length > 0 && (
        <>
          <button className="archToggle" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? '▾' : '▸'} {t('Projets archivés ({n})', { n: archived.length })}
          </button>
          {showArchived && (
            <ul className="chapters archived">
              {archived.map((p) => (
                <li key={p.id} className="withClose">
                  <button className="chap" onClick={() => { api.archiveProject(p.id, false); api.selectProject(p.id); onWrite() }} title={t('Rouvrir')}>
                    <span>{p.name}</span>
                    <span className="n">{t('Rouvrir')}</span>
                  </button>
                  <button className="closeX" onClick={() => setClosing(p.id)} aria-label={t('Supprimer le projet {name}', { name: p.name })}>×</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      </>)}
      {closingProject && (
        <CloseProjectDialog
          project={closingProject}
          onArchive={() => { api.archiveProject(closingProject.id, true); setClosing(null) }}
          onDelete={() => { api.deleteProject(closingProject.id); setClosing(null) }}
          onCancel={() => setClosing(null)}
        />
      )}

      {withMe.length > 0 && (
        <>
          {head('partages', t('Partagés avec moi'), withMe.length)}
          {isOpen('partages') && <ul className="chapters">
            {withMe.map((s) => (
              <li key={`${s.ownerId}/${s.projectId}`} className={view === 'partage' && openShared === `${s.ownerId}/${s.projectId}` ? 'on' : ''}>
                <button className="chap" onClick={() => onOpenShared(s)} title={s.mode === 'write' ? t('lecture et écriture') : t('lecture seule')}>
                  <span>{s.name}</span>
                  <span className="n">{s.ownerName}</span>
                </button>
              </li>
            ))}
          </ul>}
        </>
      )}

      {head('univers', `${t('Univers :')} ${api.universe.name}`, api.universe.entries.length, 'univers')}
      {isOpen('univers') && <ul className="chapters">
        {types().map((ty) => (
          <li key={ty.type} className={view === 'univers' && univType === ty.type ? 'on' : ''}>
            <button className="chap" onClick={() => onOpenUniverse(ty.type)}>
              <span>{ty.label}</span>
              <span className="n">{api.universe.entries.filter((e) => e.type === ty.type).length}</span>
            </button>
          </li>
        ))}
      </ul>}
      {version && (
        <div className="sideVersion" title={commit ? `commit ${commit}` : undefined}>
          Lookout v{version}
          {newVersion && <button className="newVersion" onClick={onNewVersion}>{t('Nouvelle version {v}', { v: newVersion })}</button>}
        </div>
      )}
    </aside>
  )
}

// Petit champ de texte pour renommer : Entrée valide, Échap annule.
function InlineInput({ value, onDone }: { value: string; onDone: (v: string) => void }) {
  const [v, setV] = useState(value)
  const finish = () => onDone(v.trim() || value)
  return (
    <input
      className="inline"
      autoFocus
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation() // Échap ne doit pas basculer le mode zen ici
        if (e.key === 'Enter') finish()
        if (e.key === 'Escape') onDone(value)
      }}
    />
  )
}
