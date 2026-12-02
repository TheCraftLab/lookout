// La chronologie : construite à partir des fiches Événements datées.
// Une frise verticale, de la plus ancienne à la plus récente. Quand deux
// événements sont très éloignés, on l'écrit (« · · · 58 ans plus tard · · · »).

import { useMemo } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { countNames, dateValue, entrySubtitle, formatEventDate, makeNameFinder } from '../lib/universe'
import { t } from '../lib/i18n'

type Props = { api: LibraryApi; onOpenEntry: (id: string) => void; onAdd: () => void }

export function TimelinePage({ api, onOpenEntry, onAdd }: Props) {
  const { universe, lib } = api
  const events = universe.entries.filter((e) => e.type === 'evenement')
  const dated = events
    .map((e) => ({ e, v: dateValue(e.date) }))
    .filter((x): x is { e: (typeof events)[number]; v: number } => x.v !== null)
    .sort((a, b) => a.v - b.v)
  const undated = events.filter((e) => dateValue(e.date) === null)

  // Dans quels chapitres chaque événement est-il cité ?
  const citedIn = useMemo(() => {
    const out = new Map<string, string[]>()
    const projects = lib.projects.filter((p) => p.universeId === universe.id)
    for (const ev of events) {
      const find = makeNameFinder([ev])
      const where = projects.flatMap((p) => p.chapters.filter((c) => countNames(find(c.content)).size > 0).map((c) => (projects.length > 1 ? `${p.name} · ${c.title}` : c.title)))
      out.set(ev.id, where)
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib.projects, universe])

  return (
    <div className="page">
      <div className="pageHead">
        <h2>{t('Chronologie de')} {universe.name}</h2>
        <p className="small">{t('Construite à partir des fiches Événements qui ont une date (1983, 1983-10 ou 1983-10-12). Clique un événement pour ouvrir sa fiche.')}</p>
      </div>

      {events.length === 0 && <p className="small">{t('Aucun événement pour l\'instant.')}</p>}
      <ol className="timeline">
        {dated.map(({ e, v }, i) => {
          const gap = i > 0 ? v - dated[i - 1].v : 0
          const years = Math.floor(gap)
          return (
            <li key={e.id}>
              {years >= 5 && <div className="gap">· · · {years} {t('ans plus tard · · ·')}</div>}
              <button className="tlItem" onClick={() => onOpenEntry(e.id)}>
                <span className="tlDate">{formatEventDate(e.date)}</span>
                <b>{e.name}</b>
                <span className="small">{entrySubtitle(e)}</span>
                {(citedIn.get(e.id)?.length ?? 0) > 0 && <span className="small cited">{t('Cité dans :')} {citedIn.get(e.id)!.join(', ')}</span>}
              </button>
            </li>
          )
        })}
      </ol>

      {undated.length > 0 && (
        <>
          <div className="sec">{t('Sans date')}</div>
          <div className="apps">
            {undated.map((e) => (
              <button key={e.id} onClick={() => onOpenEntry(e.id)}>
                <span>{e.name}</span>
                <span className="small">{t('ajoute une date')}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <button className="add" onClick={onAdd}>{t('+ Nouvel événement')}</button>
    </div>
  )
}
