// La colonne de gauche : projet en cours, chapitres, autres projets.

import { useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { countWords } from '../lib/text'
import { types } from '../lib/universe'
import type { EntryType } from '../types'
import type { View } from '../App'
import { locale, t } from '../lib/i18n'

type Props = {
  api: LibraryApi
  view: View
  univType: EntryType
  onOpenUniverse: (t: EntryType) => void
  onWrite: () => void
}

export function Sidebar({ api, view, univType, onOpenUniverse, onWrite }: Props) {
  const { lib, project, chapter } = api
  const [editing, setEditing] = useState<string | null>(null) // id en cours de renommage
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const projectWords = project.chapters.reduce((s, c) => s + countWords(c.content), 0)

  return (
    <aside className="side">
      {editing === project.id ? (
        <InlineInput value={project.name} onDone={(v) => { api.renameProject(project.id, v); setEditing(null) }} />
      ) : (
        <p className="proj" title={t('Double-clic pour renommer')} onDoubleClick={() => setEditing(project.id)}>
          {project.name}
        </p>
      )}
      <p className="meta">{projectWords.toLocaleString(locale())} {t('mots')}</p>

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
        {lib.projects.map((p) => (
          <li key={p.id} className={p.id === project.id ? 'on' : ''}>
            <button className="chap" onClick={() => { api.selectProject(p.id); onWrite() }}>
              <span>{p.name}</span>
              <span className="n">{p.chapters.length} {t('chap.')}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="add" onClick={() => api.addProject()}>{t('+ Nouveau projet')}</button>

      <h3>{t('Univers :')} {api.universe.name}</h3>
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
