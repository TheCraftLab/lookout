// La page Univers, en plein écran : la liste des fiches à gauche,
// la fiche choisie à droite, modifiable directement.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import type { Entry, EntryType } from '../types'
import { FIELDS, countNames, entrySubtitle, initials, makeNameFinder, relationSuggestions, resizeImage, typeInfo, types } from '../lib/universe'
import { locale, t } from '../lib/i18n'
import { applyRename, countRename, renamePairs, type RenamePair } from '../lib/rename'
import { addVersion } from '../lib/versions'
import { countWords } from '../lib/text'
import { useFlag } from '../lib/flags'
import { UniverseV2 } from './UniverseV2'

type Props = {
  api: LibraryApi
  type: EntryType
  onType: (t: EntryType) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpenChapter: (projectId: string, chapterId: string) => void
}

export function UniversePage(props: Props) {
  // Nouvelle page Univers, en test derrière son interrupteur
  const v2 = useFlag('univers-v2')
  return v2 ? <UniverseV2 {...props} /> : <UniverseV1 {...props} />
}

function UniverseV1({ api, type, onType, selectedId, onSelect, onOpenChapter }: Props) {
  const { universe } = api
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState(false)

  const list = universe.entries
    .filter((e) => e.type === type)
    .filter((e) => !query || [e.name, ...e.aliases].some((n) => n.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name, locale()))
  const selected = universe.entries.find((e) => e.id === selectedId) ?? null
  const projectsHere = api.lib.projects.filter((p) => p.universeId === universe.id)

  return (
    <div className="uniPage">
      <div className="uniList">
        <div className="uniHead">
          {renaming ? (
            <input
              className="inline"
              autoFocus
              defaultValue={universe.name}
              onBlur={(e) => { api.renameUniverse(e.target.value.trim() || universe.name); setRenaming(false) }}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            />
          ) : (
            <b title={t('Double-clic pour renommer')} onDoubleClick={() => setRenaming(true)}>{t('Univers :')} {universe.name}</b>
          )}
          <small>{projectsHere.map((p) => p.name).join(', ')}</small>
          <UniverseSwitch api={api} />
        </div>
        <input className="search" placeholder={t('Chercher une fiche')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <div className="tabs" role="tablist">
          {types().map((ty) => (
            <button key={ty.type} role="tab" aria-selected={ty.type === type} className={ty.type === type ? 'on' : ''} onClick={() => onType(ty.type)}>
              {ty.label} <span>{universe.entries.filter((e) => e.type === ty.type).length}</span>
            </button>
          ))}
        </div>
        {list.map((e) => (
          <button key={e.id} className={`card${e.id === selectedId ? ' on' : ''}`} onClick={() => onSelect(e.id)}>
            <Avatar entry={e} />
            <span className="cardText">
              <b>{e.name}</b>
              <small>{type === 'evenement' && e.date ? `${e.date} · ` : ''}{entrySubtitle(e)}</small>
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="small">{query ? t('Aucune fiche ne correspond.') : t('Aucune fiche pour l\'instant.')}</p>}
        <button className="add" onClick={() => onSelect(api.addEntry(type, query.trim() || t('Nouvelle fiche')))}>
          {t('+ Nouvelle fiche (')}{typeInfo(type).one.toLowerCase()})
        </button>
      </div>

      <div className="uniDetail">
        {selected ? (
          <EntryEditor key={selected.id} api={api} entry={selected} onSelect={onSelect} onOpenChapter={onOpenChapter} />
        ) : (
          <div className="empty">
            <h2>{typeInfo(type).label}</h2>
            <p>{t('Choisis une fiche à gauche, ou crée-en une. Les noms et surnoms de tes fiches sont reconnus dans ton texte : Ctrl+clic dessus ouvre la fiche à côté du texte.')}</p>
          </div>
        )}
      </div>
    </div>
  )
}

// Choisir l'univers utilisé par le projet en cours, ou en créer un.
function UniverseSwitch({ api }: { api: LibraryApi }) {
  const [creating, setCreating] = useState(false)
  if (creating)
    return (
      <input
        className="inline"
        autoFocus
        placeholder={t('Nom du nouvel univers')}
        onKeyDown={(e) => {
          e.stopPropagation()
          const v = (e.target as HTMLInputElement).value.trim()
          if (e.key === 'Enter' && v) { api.addUniverse(v); setCreating(false) }
          if (e.key === 'Escape') setCreating(false)
        }}
        onBlur={() => setCreating(false)}
      />
    )
  return (
    <label className="small uniSwitch">
      {t('Univers de « {name} » :', { name: api.project.name })}{' '}
      <select
        value={api.universe.id}
        onChange={(e) => (e.target.value === '__new' ? setCreating(true) : api.setProjectUniverse(e.target.value))}
      >
        {api.lib.universes.map((u) => (
          <option key={u.id} value={u.id}>{u.name}</option>
        ))}
        <option value="__new">{t('+ Nouvel univers…')}</option>
      </select>
    </label>
  )
}

export function Avatar({ entry, size = 34 }: { entry: Entry; size?: number }) {
  const color = typeInfo(entry.type).color
  return entry.image ? (
    <img className="av" src={entry.image} alt="" style={{ width: size, height: size }} />
  ) : (
    <span className="av" style={{ background: color, width: size, height: size }}>{initials(entry.name)}</span>
  )
}

// Le formulaire d'une fiche. Chaque modification est enregistrée tout de suite.
function EntryEditor({ api, entry, onSelect, onOpenChapter }: { api: LibraryApi; entry: Entry; onSelect: (id: string | null) => void; onOpenChapter: Props['onOpenChapter'] }) {
  const { universe } = api
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [relTarget, setRelTarget] = useState('')
  const [relLabel, setRelLabel] = useState('')
  const [imgError, setImgError] = useState('')
  const set = (patch: Partial<Entry>) => api.updateEntry(entry.id, patch)
  const stop = (e: React.KeyboardEvent) => e.stopPropagation() // Échap ne doit pas basculer le mode zen

  const { nameProps, renameBox } = useRenameFlow(api, entry)
  const { appearances, total } = useAppearances(api, entry)

  const others = universe.entries.filter((e) => e.id !== entry.id).sort((a, b) => a.name.localeCompare(b.name, locale()))
  // Les fiches qui ont une relation vers celle-ci
  const incoming = universe.entries.filter((e) => e.relations.some((r) => r.targetId === entry.id))

  return (
    <div className="entry">
      <div className="entryTop">
        <div className="imgBox">
          {entry.image ? <img src={entry.image} alt={t('Image de {name}', { name: entry.name })} /> : <Avatar entry={entry} size={96} />}
          <label className="chip">
            {entry.image ? t('Changer l\'image') : t('Ajouter une image')}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                try { set({ image: await resizeImage(f) }); setImgError('') } catch { setImgError(t('Image illisible.')) }
              }}
            />
          </label>
          {entry.image && <button className="chip" onClick={() => set({ image: '' })}>{t('Retirer')}</button>}
          {imgError && <p className="small err">{imgError}</p>}
        </div>
        <div className="entryNames">
          <span className="tag">{typeInfo(entry.type).one}</span>
          <input className="bigName" value={entry.name} onChange={(e) => set({ name: e.target.value })} {...nameProps} aria-label={t('Nom')} />
          {renameBox}
          <label className="lbl">
            {t('Autres noms reconnus dans le texte (séparés par des virgules)')}
            <input
              key={entry.aliases.join(', ')}
              defaultValue={entry.aliases.join(', ')}
              placeholder={entry.type === 'personnage' ? t('Rourke, le guetteur') : t('Phare, la tour')}
              onBlur={(e) => set({ aliases: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
              onKeyDown={stop}
            />
          </label>
          {entry.type === 'evenement' && (
            <label className="lbl">
              {t('Date (1983, 1983-10 ou 1983-10-12)')}
              <input value={entry.date} onChange={(e) => set({ date: e.target.value.trim() })} onKeyDown={stop} placeholder="1983-10" />
            </label>
          )}
          <p className="small">{total > 0 ? t('Apparaît {total} fois dans {length} chapitre{s}.', { total, length: appearances.length, s: appearances.length > 1 ? 's' : '' }) : t('Pas encore cité dans tes textes.')}</p>
        </div>
      </div>

      <div className="fields">
        {FIELDS[entry.type].map(([key, label]) => (
          <label key={key} className="lbl">
            {t(label)}
            <textarea
              rows={key === 'notes' ? 4 : 2}
              value={entry.fields[key] ?? ''}
              onChange={(e) => set({ fields: { ...entry.fields, [key]: e.target.value } })}
              onKeyDown={stop}
            />
          </label>
        ))}
      </div>

      <h3>{t('Relations')}</h3>
      {entry.relations.length === 0 && incoming.length === 0 && <p className="small">{t('Aucune relation.')}</p>}
      {entry.relations.map((r, i) => {
        const target = universe.entries.find((e) => e.id === r.targetId)
        if (!target) return null
        return (
          <div className="rel" key={i}>
            <button className="link" onClick={() => onSelect(target.id)}>{target.name}</button>
            <span>{r.label}</span>
            <button className="x" aria-label={t('Retirer la relation')} onClick={() => set({ relations: entry.relations.filter((_, j) => j !== i) })}>×</button>
          </div>
        )
      })}
      {incoming.map((e) => (
        <div className="rel" key={'in' + e.id}>
          <button className="link" onClick={() => onSelect(e.id)}>{e.name}</button>
          <span className="small">{e.relations.find((r) => r.targetId === entry.id)?.label} {t('(depuis sa fiche)')}</span>
        </div>
      ))}
      <div className="relAdd">
        <select value={relTarget} onChange={(e) => setRelTarget(e.target.value)}>
          <option value="">{t('Lier à une fiche…')}</option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>{o.name} ({typeInfo(o.type).one.toLowerCase()})</option>
          ))}
        </select>
        <input placeholder={t('Nature du lien (ex. : {example})', { example: relationSuggestions(entry.type, universe.entries.find((o) => o.id === relTarget)?.type ?? entry.type)[0] })} value={relLabel} onChange={(e) => setRelLabel(e.target.value)} onKeyDown={stop} />
        <button
          className="chip"
          disabled={!relTarget}
          onClick={() => {
            set({ relations: [...entry.relations, { targetId: relTarget, label: relLabel.trim() }] })
            setRelTarget('')
            setRelLabel('')
          }}
        >
          {t('Ajouter')}
        </button>
      </div>

      <h3>{t('Apparitions')}</h3>
      {appearances.length === 0 && <p className="small">{t('Écris son nom (ou un de ses surnoms) dans un chapitre et il apparaîtra ici.')}</p>}
      <div className="apps">
        {appearances.map((a) => (
          <button key={a.chapter.id} onClick={() => onOpenChapter(a.project.id, a.chapter.id)}>
            <span>{a.project.name} · {a.chapter.title}</span>
            <span>{a.count} {t('fois')}</span>
          </button>
        ))}
      </div>

      <div className="danger-zone">
        {confirmDelete ? (
          <>
            <span className="small">{t('Supprimer « {name} » ? Le texte de tes chapitres ne change pas.', { name: entry.name })}</span>
            <button className="chip danger" onClick={() => { api.deleteEntry(entry.id); onSelect(null) }}>{t('Supprimer')}</button>
            <button className="chip" onClick={() => setConfirmDelete(false)}>{t('Annuler')}</button>
          </>
        ) : (
          <button className="chip" onClick={() => setConfirmDelete(true)}>{t('Supprimer la fiche')}</button>
        )}
      </div>
    </div>
  )
}

// ---- Renommer partout ----
// On retient le nom au moment où tu cliques dans le champ. Quand tu en
// sors, si l'ancien nom est dans tes chapitres, on propose de le remplacer.
// Partagé par l'ancienne et la nouvelle page Univers.
export function useRenameFlow(api: LibraryApi, entry: Entry) {
  const { universe } = api
  const nameBefore = useRef(entry.name)
  const [rename, setRename] = useState<{ pairs: RenamePair[]; from: string; to: string; count: number; chapters: number } | null>(null)
  const [keepAlias, setKeepAlias] = useState(false)
  const [renameDone, setRenameDone] = useState('')
  // Sur téléphone, l'encadré s'affiche souvent sous le bas de l'écran (et
  // le clavier qui se ferme décale la page) : on le fait défiler à la vue.
  const renameRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!rename) return
    const id = window.setTimeout(() => renameRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 250)
    return () => window.clearTimeout(id)
  }, [rename])
  // Tous les chapitres des projets qui utilisent cet univers
  const universeChapters = () =>
    api.lib.projects.filter((p) => p.universeId === universe.id).flatMap((p) => p.chapters.map((c) => ({ projectId: p.id, chapter: c })))
  const onNameDone = () => {
    const from = nameBefore.current
    const pairs = renamePairs(from, entry.name, entry.type)
    nameBefore.current = entry.name
    if (!pairs.length) return
    const counts = universeChapters().map((x) => countRename(x.chapter.content, pairs))
    const count = counts.reduce((s, n) => s + n, 0)
    if (count > 0) {
      setRename({ pairs, from, to: entry.name.trim(), count, chapters: counts.filter((n) => n > 0).length })
      setKeepAlias(false)
      setRenameDone('')
    }
  }
  const applyRenameEverywhere = async () => {
    if (!rename) return
    const changed: { projectId: string; chapterId: string; content: string }[] = []
    for (const { projectId, chapter } of universeChapters()) {
      const next = applyRename(chapter.content, rename.pairs)
      if (next === chapter.content) continue
      // Une version avant le changement : on peut revenir en arrière (menu Versions).
      await addVersion({ chapterId: chapter.id, content: chapter.content, words: countWords(chapter.content), source: 'avant renommage' })
      changed.push({ projectId, chapterId: chapter.id, content: next })
    }
    const aliases = keepAlias && !entry.aliases.includes(rename.from) ? [...entry.aliases, rename.from] : entry.aliases
    api.applyReplacements(changed, [{ entryId: entry.id, patch: { aliases } }])
    setRenameDone(t('{count} remplacement{s} dans {n} chapitre{ns}. Une version de chaque chapitre est gardée (menu Versions).', { count: rename.count, s: rename.count > 1 ? 's' : '', n: changed.length, ns: changed.length > 1 ? 's' : '' }))
    setRename(null)
  }
  const nameProps = {
    onFocus: () => { nameBefore.current = entry.name },
    onBlur: onNameDone,
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      e.stopPropagation() // Échap ne doit pas basculer le mode zen
      if (e.key === 'Enter') e.currentTarget.blur()
    },
  }
  const renameBox = (
    <>
      {rename && (
        <div className="renameBox" role="alert" ref={renameRef}>
          <p>
            {t('« {from} » apparaît {count} fois dans {n} chapitre{ns}. Remplacer par « {to} » ?', {
              from: rename.from, to: rename.to, count: rename.count, n: rename.chapters, ns: rename.chapters > 1 ? 's' : '',
            })}
          </p>
          {rename.pairs.length > 1 && (
            <p className="small">{t('Le prénom seul aussi : « {from} » devient « {to} ».', { from: rename.pairs[1].from, to: rename.pairs[1].to })}</p>
          )}
          <label className="small check">
            <input type="checkbox" checked={keepAlias} onChange={(e) => setKeepAlias(e.target.checked)} />
            {t('Garder « {from} » comme autre nom reconnu', { from: rename.from })}
          </label>
          <div className="renameBtns">
            <button className="chip primary" onClick={() => void applyRenameEverywhere()}>{t('Remplacer partout')}</button>
            <button className="chip" onClick={() => setRename(null)}>{t('Garder l\'ancien texte')}</button>
          </div>
        </div>
      )}
      {renameDone && <p className="small ok">{renameDone}</p>}
    </>
  )
  return { nameProps, renameBox }
}

// Où apparaît cette fiche, dans tous les projets de l'univers ?
export function useAppearances(api: LibraryApi, entry: Entry) {
  const { universe } = api
  const appearances = useMemo(() => {
    const find = makeNameFinder([entry])
    return api.lib.projects
      .filter((p) => p.universeId === universe.id)
      .flatMap((p) => p.chapters.map((c) => ({ project: p, chapter: c, count: countNames(find(c.content)).get(entry.id) ?? 0 })))
      .filter((x) => x.count > 0)
  }, [api.lib.projects, universe.id, entry])
  return { appearances, total: appearances.reduce((s, a) => s + a.count, 0) }
}
