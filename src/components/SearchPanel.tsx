// Le panneau « Chercher » à droite du texte.
// On cherche dans le chapitre, dans tout le projet, ou dans tout l'univers
// (tous les projets qui le partagent, et les fiches).

import { useMemo } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { FIELDS, typeInfo } from '../lib/universe'
import { findAll, makeSearchRegex, replaceAllIn, replaceOne, snippet, type Hit } from '../lib/search'
import { addVersion } from '../lib/versions'
import { countWords } from '../lib/text'
import type { Entry } from '../types'
import { t } from '../lib/i18n'

export type SearchScope = 'chapitre' | 'projet' | 'univers'
export type SearchState = { query: string; replacement: string; scope: SearchScope; wholeWord: boolean; caseSensitive: boolean }
export const EMPTY_SEARCH: SearchState = { query: '', replacement: '', scope: 'projet', wholeWord: false, caseSensitive: false }

// Un endroit où l'on cherche : un chapitre, ou un champ d'une fiche.
type Place =
  | { kind: 'chapter'; key: string; projectId: string; chapterId: string; label: string; text: string }
  | { kind: 'entry'; key: string; entry: Entry; field: string; label: string; text: string }

type Props = {
  api: LibraryApi
  search: SearchState
  onChange: (s: SearchState) => void
  onGoto: (projectId: string, chapterId: string, hit: Hit) => void
  onOpenEntry: (id: string) => void
  onDone: (message: string) => void
  onClose: () => void
}

export function SearchPanel({ api, search, onChange, onGoto, onOpenEntry, onDone, onClose }: Props) {
  const set = (patch: Partial<SearchState>) => onChange({ ...search, ...patch })
  const stop = (e: React.KeyboardEvent) => e.stopPropagation() // Échap ne bascule pas le mode zen
  const re = useMemo(() => makeSearchRegex(search.query, search), [search])

  // 1. La liste des endroits où chercher, selon la portée choisie.
  const places = useMemo<Place[]>(() => {
    const { lib, project, chapter, universe } = api
    const chap = (p: typeof project, c: typeof chapter): Place => ({
      kind: 'chapter',
      key: c.id,
      projectId: p.id,
      chapterId: c.id,
      label: lib.projects.length > 1 ? `${p.name} · ${c.title}` : c.title,
      text: c.content,
    })
    if (search.scope === 'chapitre') return [chap(project, chapter)]
    if (search.scope === 'projet') return project.chapters.map((c) => chap(project, c))
    const chapters = lib.projects.filter((p) => p.universeId === universe.id).flatMap((p) => p.chapters.map((c) => chap(p, c)))
    const entries = universe.entries.flatMap((e): Place[] => {
      const label = t('Fiche {n} : {name}', { n: typeInfo(e.type).one.toLowerCase(), name: e.name })
      return [
        { kind: 'entry', key: e.id + ':name', entry: e, field: 'name', label, text: e.name },
        { kind: 'entry', key: e.id + ':aliases', entry: e, field: 'aliases', label: label + ' (surnoms)', text: e.aliases.join(', ') },
        ...FIELDS[e.type].map(([k, l]): Place => ({ kind: 'entry', key: `${e.id}:${k}`, entry: e, field: k, label: `${label} (${t(l).toLowerCase()})`, text: e.fields[k] ?? '' })),
      ]
    })
    return [...chapters, ...entries]
  }, [api, search.scope])

  // 2. Les résultats dans chaque endroit.
  const results = useMemo(() => places.map((place) => ({ place, hits: findAll(place.text, re) })).filter((r) => r.hits.length > 0), [places, re])
  const total = results.reduce((s, r) => s + r.hits.length, 0)
  const nbChapters = results.filter((r) => r.place.kind === 'chapter').length
  const nbEntries = new Set(results.filter((r) => r.place.kind === 'entry').map((r) => (r.place as { entry: Entry }).entry.id)).size

  // Nouveau contenu d'une fiche après remplacement dans un de ses champs.
  const entryPatch = (place: Extract<Place, { kind: 'entry' }>, newText: string, patch: Partial<Entry>): Partial<Entry> => {
    if (place.field === 'name') return { ...patch, name: newText.trim() || place.entry.name }
    if (place.field === 'aliases') return { ...patch, aliases: newText.split(',').map((x) => x.trim()).filter(Boolean) }
    return { ...patch, fields: { ...place.entry.fields, ...patch.fields, [place.field]: newText } }
  }

  // 3. Remplacer : on garde d'abord une version de chaque chapitre touché.
  const apply = async (items: { place: Place; newText: string }[], count: number) => {
    const chapters: { projectId: string; chapterId: string; content: string }[] = []
    const patches = new Map<string, Partial<Entry>>()
    for (const { place, newText } of items) {
      if (place.kind === 'chapter') {
        await addVersion({ chapterId: place.chapterId, content: place.text, words: countWords(place.text), source: 'avant remplacement' })
        chapters.push({ projectId: place.projectId, chapterId: place.chapterId, content: newText })
      } else {
        patches.set(place.entry.id, entryPatch(place, newText, patches.get(place.entry.id) ?? {}))
      }
    }
    api.applyReplacements(chapters, [...patches].map(([entryId, patch]) => ({ entryId, patch })))
    onDone(t('{count} remplacement{s}. Une version de chaque chapitre touché est gardée (menu Versions).', { count, s: count > 1 ? 's' : '' }))
  }
  const replaceEverything = () => {
    if (!re) return
    void apply(results.map((r) => ({ place: r.place, newText: replaceAllIn(r.place.text, re, search.replacement) })), total)
  }
  const replaceThis = (place: Place, hit: Hit) => void apply([{ place, newText: replaceOne(place.text, hit, search.replacement) }], 1)

  return (
    <aside className="drawer search" aria-label={t('Chercher et remplacer')}>
      <div className="drawerHead">
        <b>{t('Chercher et remplacer')}</b>
        <button className="x" onClick={onClose} aria-label={t('Fermer le panneau')}>×</button>
      </div>
      <input className="search" autoFocus placeholder={t('Chercher')} value={search.query} onChange={(e) => set({ query: e.target.value })} onKeyDown={stop} />
      <input className="search" placeholder={t('Remplacer par')} value={search.replacement} onChange={(e) => set({ replacement: e.target.value })} onKeyDown={stop} />
      <div className="tabs" role="radiogroup" aria-label={t('Où chercher')}>
        {(['chapitre', 'projet', 'univers'] as const).map((s) => (
          <button key={s} role="radio" aria-checked={search.scope === s} className={search.scope === s ? 'on' : ''} onClick={() => set({ scope: s })}>
            {s === 'chapitre' ? t('Ce chapitre') : s === 'projet' ? t('Ce projet') : t('Tout l\'univers')}
          </button>
        ))}
      </div>
      <div className="opts">
        <label><input type="checkbox" checked={search.wholeWord} onChange={(e) => set({ wholeWord: e.target.checked })} /> {t('Mot entier')}</label>
        <label><input type="checkbox" checked={search.caseSensitive} onChange={(e) => set({ caseSensitive: e.target.checked })} /> {t('Majuscules exactes')}</label>
      </div>

      {search.query && (
        <p className="small">
          {total === 0
            ? t('Aucun résultat.')
            : t('{total} résultat{s}', { total, s: total > 1 ? 's' : '' }) +
              (nbChapters ? t(' dans {nbChapters} chapitre{s}', { nbChapters, s: nbChapters > 1 ? 's' : '' }) : '') +
              (nbEntries ? t(nbChapters ? ' et {nbEntries} fiche{s}' : ' dans {nbEntries} fiche{s}', { nbEntries, s: nbEntries > 1 ? 's' : '' }) : '')}
        </p>
      )}
      {total > 0 && (
        <button className="chip primary" onClick={replaceEverything}>
          {t('Tout remplacer (')}{total})
        </button>
      )}

      <div className="hits">
        {results.map(({ place, hits }) => (
          <div key={place.key}>
            <div className="sec">{place.label}</div>
            {hits.slice(0, 50).map((hit) => {
              const s = snippet(place.text, hit)
              const open = () => (place.kind === 'chapter' ? onGoto(place.projectId, place.chapterId, hit) : onOpenEntry(place.entry.id))
              return (
                <div className="hit" key={hit.start}>
                  <button className="hitText" onClick={open}>
                    {s.before}<mark>{s.match}</mark>{s.after}
                  </button>
                  <button className="chip" onClick={() => replaceThis(place, hit)} title={t('Remplacer celui-ci')}>{t('Remplacer')}</button>
                </div>
              )
            })}
            {hits.length > 50 && <p className="small">{t('… et')} {hits.length - 50} {t('autres.')}</p>}
          </div>
        ))}
      </div>
    </aside>
  )
}
