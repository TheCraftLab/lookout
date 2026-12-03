// La nouvelle page Univers (en test, interrupteur « univers-v2 »).
// Plus calme que l'ancienne : à gauche on navigue (univers, types, fiches),
// à droite on lit la fiche ; on clique sur un texte pour le modifier, et les
// champs vides deviennent des boutons « + Rôle », « + Apparence »...
// Sur téléphone, la liste et la fiche sont deux écrans.

import { useEffect, useRef, useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import type { Entry, EntryType } from '../types'
import { FIELDS, entrySubtitle, relationSuggestions, resizeImage, typeInfo, types } from '../lib/universe'
import { locale, t } from '../lib/i18n'
import { Avatar, useAppearances, useRenameFlow } from './UniversePage'

type Props = {
  api: LibraryApi
  type: EntryType
  onType: (t: EntryType) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpenChapter: (projectId: string, chapterId: string) => void
}

const stop = (e: React.KeyboardEvent) => e.stopPropagation() // Échap ne doit pas basculer le mode zen

// Ferme un menu quand on clique ou touche ailleurs.
function useOutside(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    document.addEventListener('pointerdown', h)
    return () => document.removeEventListener('pointerdown', h)
  }, [open, onClose])
  return ref
}

export function UniverseV2({ api, type, onType, selectedId, onSelect, onOpenChapter }: Props) {
  const { universe } = api
  const [query, setQuery] = useState('')
  const list = universe.entries
    .filter((e) => e.type === type)
    .filter((e) => !query || [e.name, ...e.aliases].some((n) => n.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name, locale()))
  const selected = universe.entries.find((e) => e.id === selectedId) ?? null

  return (
    <div className={`uniPage v2${selected ? ' hasSel' : ''}`}>
      <div className="uniList">
        <UniverseMenu api={api} />
        <nav className="uniTypes" aria-label={t('Types de fiches')}>
          {types().map((ty) => (
            <button key={ty.type} aria-current={ty.type === type ? 'true' : undefined} className={ty.type === type ? 'on' : ''} onClick={() => { onType(ty.type); setQuery('') }}>
              <i style={{ background: ty.color }} />
              {ty.label}
              <em>{universe.entries.filter((e) => e.type === ty.type).length}</em>
            </button>
          ))}
        </nav>
        <input className="search" placeholder={t('Chercher dans les {type}', { type: typeInfo(type).label.toLowerCase() })} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={stop} />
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
          {t('+ Nouvelle fiche')}
        </button>
      </div>

      <div className="uniDetail">
        {selected ? (
          <EntryView key={selected.id} api={api} entry={selected} onSelect={onSelect} onOpenChapter={onOpenChapter} />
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

// « Mon univers ▾ » : renommer l'univers, choisir celui du projet, en créer un.
function UniverseMenu({ api }: { api: LibraryApi }) {
  const { universe } = api
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'' | 'rename' | 'new'>('')
  const ref = useOutside(open, () => setOpen(false))
  const users = api.lib.projects.filter((p) => p.universeId === universe.id).map((p) => p.name)
  if (mode)
    return (
      <input
        className="uniInline"
        autoFocus
        defaultValue={mode === 'rename' ? universe.name : ''}
        placeholder={mode === 'new' ? t('Nom du nouvel univers') : undefined}
        aria-label={mode === 'new' ? t('Nom du nouvel univers') : t('Renommer l\'univers')}
        onBlur={(e) => {
          const v = e.target.value.trim()
          if (v && mode === 'rename') api.renameUniverse(v)
          if (v && mode === 'new') api.addUniverse(v)
          setMode('')
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') { e.currentTarget.value = ''; e.currentTarget.blur() }
        }}
      />
    )
  return (
    <div className="uniMenuWrap" ref={ref}>
      <button className="uniBtn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{universe.name}</span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="menu uniMenu">
          <div className="menuHead">
            <b>{t('Univers de « {name} »', { name: api.project.name })}</b>
            {users.length > 0 && <span className="small">{t('Utilisé par : {list}', { list: users.join(', ') })}</span>}
          </div>
          {api.lib.universes.map((u) => (
            <button key={u.id} role="menuitemradio" aria-checked={u.id === universe.id} onClick={() => { api.setProjectUniverse(u.id); setOpen(false) }}>
              {u.name} {u.id === universe.id && <span aria-hidden>✓</span>}
            </button>
          ))}
          <button onClick={() => { setMode('new'); setOpen(false) }}>{t('+ Nouvel univers…')}</button>
          <button onClick={() => { setMode('rename'); setOpen(false) }}>{t('Renommer l\'univers')}</button>
        </div>
      )}
    </div>
  )
}

// Une fiche : en-tête, description, liens, apparitions.
function EntryView({ api, entry, onSelect, onOpenChapter }: { api: LibraryApi; entry: Entry; onSelect: (id: string | null) => void; onOpenChapter: Props['onOpenChapter'] }) {
  const set = (patch: Partial<Entry>) => api.updateEntry(entry.id, patch)
  const { nameProps, renameBox } = useRenameFlow(api, entry)
  const { appearances, total } = useAppearances(api, entry)
  const [menu, setMenu] = useState(false)
  const menuRef = useOutside(menu, () => setMenu(false))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [imgError, setImgError] = useState('')
  const [addingAlias, setAddingAlias] = useState(false)
  // Les champs vides qu'on vient d'ouvrir avec « + Rôle »
  const [opened, setOpened] = useState<string[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const appsRef = useRef<HTMLHeadingElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const fields = FIELDS[entry.type]
  const shown = fields.filter(([k]) => (entry.fields[k] ?? '').trim() || opened.includes(k))
  const missing = fields.filter(([k]) => !shown.some(([s]) => s === k))
  const closeField = (k: string) => {
    setEditing(null)
    if (!(entry.fields[k] ?? '').trim()) {
      setOpened((o) => o.filter((x) => x !== k))
      if (k in entry.fields) { const rest = { ...entry.fields }; delete rest[k]; set({ fields: rest }) }
    }
  }

  return (
    <div className="entry v2">
      <button className="uniBack" onClick={() => onSelect(null)}>← {typeInfo(entry.type).label}</button>
      <div className="evHead">
        <button className="evAv" onClick={() => fileRef.current?.click()} title={entry.image ? t('Changer l\'image') : t('Ajouter une image')}>
          {entry.image ? <img src={entry.image} alt={t('Image de {name}', { name: entry.name })} /> : <Avatar entry={entry} size={84} />}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try { set({ image: await resizeImage(f) }); setImgError('') } catch { setImgError(t('Image illisible.')) }
          }}
        />
        <div className="evTitle">
          <span className="tag">{typeInfo(entry.type).one}</span>
          <input className="bigName" value={entry.name} onChange={(e) => set({ name: e.target.value })} {...nameProps} aria-label={t('Nom')} />
          <div className="evChips">
            {entry.aliases.map((a, i) => (
              <span className="aliasChip" key={a + i}>
                {a}
                <button aria-label={t('Retirer « {name} »', { name: a })} onClick={() => set({ aliases: entry.aliases.filter((_, j) => j !== i) })}>×</button>
              </span>
            ))}
            {addingAlias ? (
              <input
                className="aliasInput"
                autoFocus
                aria-label={t('Autre nom reconnu dans le texte')}
                placeholder={entry.type === 'personnage' ? t('Rourke, le guetteur') : t('Phare, la tour')}
                onBlur={(e) => {
                  const add = e.target.value.split(',').map((x) => x.trim()).filter((x) => x && !entry.aliases.includes(x))
                  if (add.length) set({ aliases: [...entry.aliases, ...add] })
                  setAddingAlias(false)
                }}
                onKeyDown={(e) => { stop(e); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = ''; e.currentTarget.blur() } }}
              />
            ) : (
              <button className="ghostChip" onClick={() => setAddingAlias(true)} title={t('Un surnom, un diminutif : il sera reconnu dans ton texte.')}>{t('+ autre nom')}</button>
            )}
          </div>
          <button className="evCited" onClick={() => appsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} disabled={total === 0}>
            {total > 0 ? t('Cité {total} fois dans {length} chapitre{s} ↓', { total, length: appearances.length, s: appearances.length > 1 ? 's' : '' }) : t('Pas encore cité dans tes textes.')}
          </button>
          {imgError && <p className="small err">{imgError}</p>}
        </div>
        <div className="evMore" ref={menuRef}>
          <button className="moreBtn" aria-label={t('Actions de la fiche')} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>
          {menu && (
            <div className="menu">
              <button onClick={() => { setMenu(false); fileRef.current?.click() }}>{entry.image ? t('Changer l\'image') : t('Ajouter une image')}</button>
              {entry.image && <button onClick={() => { setMenu(false); set({ image: '' }) }}>{t('Retirer l\'image')}</button>}
              <button className="danger" onClick={() => { setMenu(false); setConfirmDelete(true) }}>{t('Supprimer la fiche')}</button>
            </div>
          )}
        </div>
      </div>
      {confirmDelete && (
        <div className="renameBox" role="alert">
          <p>{t('Supprimer « {name} » ? Le texte de tes chapitres ne change pas.', { name: entry.name })}</p>
          <div className="renameBtns">
            <button className="chip danger" onClick={() => { api.deleteEntry(entry.id); onSelect(null) }}>{t('Supprimer')}</button>
            <button className="chip" onClick={() => setConfirmDelete(false)}>{t('Annuler')}</button>
          </div>
        </div>
      )}
      {renameBox}

      <section className="evSec">
        <h3>{t('Description')}</h3>
        {entry.type === 'evenement' && (
          <label className="evField">
            <span>{t('Date (1983, 1983-10 ou 1983-10-12)')}</span>
            <input value={entry.date} onChange={(e) => set({ date: e.target.value.trim() })} onKeyDown={stop} placeholder="1983-10" />
          </label>
        )}
        {shown.length === 0 && <p className="small">{t('Rien encore. Ajoute ce qui compte pour ton histoire :')}</p>}
        {shown.map(([k, label]) =>
          editing === k ? (
            <label className="evField" key={k}>
              <span>{t(label)}</span>
              <textarea
                autoFocus
                rows={k === 'notes' ? 5 : 3}
                value={entry.fields[k] ?? ''}
                onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                onChange={(e) => set({ fields: { ...entry.fields, [k]: e.target.value } })}
                onBlur={() => closeField(k)}
                onKeyDown={(e) => { stop(e); if (e.key === 'Escape') e.currentTarget.blur() }}
              />
            </label>
          ) : (
            <button className="evField read" key={k} onClick={() => setEditing(k)}>
              <span>{t(label)}</span>
              <p>{(entry.fields[k] ?? '').trim() || <i>{t('Vide, clique pour écrire')}</i>}</p>
            </button>
          ),
        )}
        {missing.length > 0 && (
          <div className="evAdd">
            {missing.map(([k, label]) => (
              <button key={k} className="ghostChip" onClick={() => { setOpened((o) => [...o, k]); setEditing(k) }}>+ {t(label)}</button>
            ))}
          </div>
        )}
      </section>

      <Links api={api} entry={entry} onSelect={onSelect} />

      <section className="evSec">
        <h3 ref={appsRef}>{t('Apparitions')}</h3>
        {appearances.length === 0 && <p className="small">{t('Écris son nom (ou un de ses surnoms) dans un chapitre et il apparaîtra ici.')}</p>}
        <div className="apps">
          {appearances.map((a) => (
            <button key={a.chapter.id} onClick={() => onOpenChapter(a.project.id, a.chapter.id)}>
              <span>{a.project.name} · {a.chapter.title}</span>
              <span>{a.count} {t('fois')}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

// Les liens vers d'autres fiches, avec des exemples adaptés aux deux types.
function Links({ api, entry, onSelect }: { api: LibraryApi; entry: Entry; onSelect: (id: string | null) => void }) {
  const { universe } = api
  const set = (patch: Partial<Entry>) => api.updateEntry(entry.id, patch)
  const others = universe.entries.filter((e) => e.id !== entry.id).sort((a, b) => a.name.localeCompare(b.name, locale()))
  const incoming = universe.entries.filter((e) => e.relations.some((r) => r.targetId === entry.id))
  const [adding, setAdding] = useState(false)
  const [target, setTarget] = useState('')
  const [label, setLabel] = useState('')
  const targetEntry = others.find((o) => o.id === target)
  const sugg = targetEntry ? relationSuggestions(entry.type, targetEntry.type) : []

  return (
    <section className="evSec">
      <h3>{t('Liens')}</h3>
      {entry.relations.map((r, i) => {
        const to = universe.entries.find((e) => e.id === r.targetId)
        if (!to) return null
        return (
          <div className="rel" key={i}>
            <button className="link" onClick={() => onSelect(to.id)}>{to.name}</button>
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
      {adding ? (
        <>
          <div className="relAdd">
            <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t('Lier à une fiche…')}>
              <option value="">{t('Lier à une fiche…')}</option>
              {others.map((o) => (
                <option key={o.id} value={o.id}>{o.name} ({typeInfo(o.type).one.toLowerCase()})</option>
              ))}
            </select>
            <input
              placeholder={sugg.length ? t('Nature du lien (ex. : {example})', { example: sugg[0] }) : t('Nature du lien')}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={stop}
            />
            <button
              className="chip primary"
              disabled={!target}
              onClick={() => {
                set({ relations: [...entry.relations, { targetId: target, label: label.trim() }] })
                setTarget('')
                setLabel('')
                setAdding(false)
              }}
            >
              {t('Ajouter')}
            </button>
          </div>
          {sugg.length > 0 && (
            <div className="evAdd">
              {sugg.map((s) => (
                <button key={s} className={`ghostChip${label === s ? ' on' : ''}`} onClick={() => setLabel(s)}>{s}</button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="evAdd">
          {entry.relations.length === 0 && incoming.length === 0 && <span className="small">{t('Aucune relation.')}</span>}
          <button className="ghostChip" onClick={() => setAdding(true)}>{t('+ Lier à une fiche')}</button>
        </div>
      )}
    </section>
  )
}
