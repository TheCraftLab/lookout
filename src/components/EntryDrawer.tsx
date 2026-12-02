// Le panneau « Fiches » à droite du texte.
// En haut : la fiche ouverte (par Ctrl+clic sur un nom).
// En bas : qui et quoi apparaît dans ce chapitre.

import type { LibraryApi } from '../hooks/useLibrary'
import { FIELDS, typeInfo } from '../lib/universe'
import { Avatar } from './UniversePage'
import { t } from '../lib/i18n'

type Props = {
  api: LibraryApi
  entryId: string | null
  counts: Map<string, number> // apparitions dans le chapitre en cours
  onOpen: (id: string) => void
  onEdit: (id: string) => void
  onClose: () => void
}

export function EntryDrawer({ api, entryId, counts, onOpen, onEdit, onClose }: Props) {
  const entries = api.universe.entries
  const entry = entries.find((e) => e.id === entryId)
  const inChapter = [...counts.entries()]
    .map(([id, n]) => ({ e: entries.find((x) => x.id === id), n }))
    .filter((x) => x.e)
    .sort((a, b) => b.n - a.n)

  return (
    <aside className="drawer" aria-label={t('Fiches')}>
      <div className="drawerHead">
        <b>{t('Fiches')}</b>
        <button className="x" onClick={onClose} aria-label={t('Fermer le panneau')}>×</button>
      </div>
      {entry ? (
        <div className="drawerEntry">
          <span className="tag">{typeInfo(entry.type).one}</span>
          <h4>{entry.name}</h4>
          {entry.image ? <img className="portrait" src={entry.image} alt="" /> : null}
          {entry.date && <p className="small">{t('Date :')} {entry.date}</p>}
          <dl>
            {FIELDS[entry.type]
              .filter(([k]) => entry.fields[k]?.trim())
              .map(([k, label]) => (
                <div key={k}>
                  <dt>{t(label)}</dt>
                  <dd>{entry.fields[k]}</dd>
                </div>
              ))}
          </dl>
          {entry.relations.length > 0 && (
            <>
              <div className="sec">{t('Relations')}</div>
              {entry.relations.map((r, i) => {
                const t = entries.find((x) => x.id === r.targetId)
                return t ? (
                  <div className="rel" key={i}>
                    <button className="link" onClick={() => onOpen(t.id)}>{t.name}</button>
                    <span>{r.label}</span>
                  </div>
                ) : null
              })}
            </>
          )}
          <button className="chip" style={{ marginTop: 10 }} onClick={() => onEdit(entry.id)}>{t('Modifier la fiche')}</button>
        </div>
      ) : (
        <p className="small">{t('Ctrl+clic (ou Cmd+clic) sur un nom souligné pour ouvrir sa fiche ici.')}</p>
      )}

      <div className="sec">{t('Dans ce chapitre')}</div>
      {inChapter.length === 0 && <p className="small">{t('Aucun nom de tes fiches n\'est cité ici.')}</p>}
      <div className="apps">
        {inChapter.map(({ e, n }) => (
          <button key={e!.id} onClick={() => onOpen(e!.id)} className={e!.id === entryId ? 'on' : ''}>
            <span className="appName"><Avatar entry={e!} size={22} /> {e!.name}</span>
            <span>{n}</span>
          </button>
        ))}
      </div>
    </aside>
  )
}
