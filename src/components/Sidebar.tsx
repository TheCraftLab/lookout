// La colonne de gauche : projet en cours, chapitres, autres projets.

import { useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { countWords } from '../lib/text'
import { types } from '../lib/universe'
import type { EntryType } from '../types'
import type { View } from '../App'
import { locale, t } from '../lib/i18n'
import { CloseProjectDialog } from './CloseProjectDialog'
import type { MyShare, SharedWithMe } from '../lib/shares'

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
}

export function Sidebar({ api, view, univType, onOpenUniverse, onWrite, shares, withMe, openShared, onShare, onOpenShared }: Props) {
  const { lib, project, chapter } = api
  const [editing, setEditing] = useState<string | null>(null) // id en cours de renommage
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [closing, setClosing] = useState<string | null>(null) // projet dont on ouvre la fenêtre « Fermer »
  const [showArchived, setShowArchived] = useState(false)
  const archived = lib.projects.filter((p) => p.archived)
  const closingProject = lib.projects.find((p) => p.id === closing)

  const projectWords = project.chapters.reduce((s, c) => s + countWords(c.content), 0)

  return (
    <aside className="side" data-tour="side">
      {editing === project.id ? (
        <InlineInput value={project.name} onDone={(v) => { api.renameProject(project.id, v); setEditing(null) }} />
      ) : (
        <p className="proj" title={t('Double-clic pour renommer')} onDoubleClick={() => setEditing(project.id)}>
          {project.name}
        </p>
      )}
      <p className="meta">
        {projectWords.toLocaleString(locale())} {t('mots')} ·{' '}
        <button className="linkBtn" onClick={onShare}>{shares.some((s) => s.projectId === project.id) ? t('Partagé') : t('Partager')}</button>
      </p>

      <h3>{t('Chapitres')}</h3>
      <ul className="chapters">
        {project.chapters.map((c, i) => (
          <li key={c.id} className={c.id === chapter.id ? 'on' : ''}>
            {editing === c.id ? (
              <InlineInput value={c.title} onDone={(v) => { api.renameChapter(c.id, v); setEditing(null) }} />
            ) : (
              <button className="chap" onClick={() => { api.selectChapter(c.id); onWrite() }} onDoubleClick={() => setEditing(c.id)} title={t('Double-clic pour renommer')}>
                <span>{c.title}</span>
                <span className="n">{countWords(c.content).toLocaleString(locale())}</span>
              </button>
            )}
            {c.id === chapter.id && editing !== c.id && (
              <div className="chapActions">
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

      <h3>{t('Projets')}</h3>
      <ul className="chapters">
        {lib.projects.filter((p) => !p.archived).map((p) => (
          <li key={p.id} className={`withClose${p.id === project.id ? ' on' : ''}`}>
            <button className="chap" onClick={() => { api.selectProject(p.id); onWrite() }}>
              <span>
                {p.name}
                {shares.some((s) => s.projectId === p.id) && <span className="sharedIcon" title={t('Projet partagé')}>⇄</span>}
              </span>
              <span className="n">{p.chapters.length} {t('chap.')}</span>
            </button>
            <button className="closeX" onClick={() => setClosing(p.id)} aria-label={t('Fermer le projet {name}', { name: p.name })} title={t('Archiver ou supprimer')}>×</button>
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
          <h3>{t('Partagés avec moi')}</h3>
          <ul className="chapters">
            {withMe.map((s) => (
              <li key={`${s.ownerId}/${s.projectId}`} className={view === 'partage' && openShared === `${s.ownerId}/${s.projectId}` ? 'on' : ''}>
                <button className="chap" onClick={() => onOpenShared(s)} title={s.mode === 'write' ? t('lecture et écriture') : t('lecture seule')}>
                  <span>{s.name}</span>
                  <span className="n">{s.ownerName}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 data-tour="univers">{t('Univers :')} {api.universe.name}</h3>
      <ul className="chapters">
        {types().map((ty) => (
          <li key={ty.type} className={view === 'univers' && univType === ty.type ? 'on' : ''}>
            <button className="chap" onClick={() => onOpenUniverse(ty.type)}>
              <span>{ty.label}</span>
              <span className="n">{api.universe.entries.filter((e) => e.type === ty.type).length}</span>
            </button>
          </li>
        ))}
      </ul>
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
