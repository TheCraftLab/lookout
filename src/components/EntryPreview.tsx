// Petite carte d'aperçu d'une fiche, au survol d'un nom reconnu dans le
// texte (fonction en test #20, interrupteur « apercu-fiches »).
// Elle ne prend jamais la souris (pointer-events: none) : on continue
// d'écrire et de cliquer dans le texte comme si elle n'était pas là.

import type { Entry } from '../types'
import { FIELDS, initials, typeInfo } from '../lib/universe'
import { t } from '../lib/i18n'

const W = 280 // largeur de la carte (voir .entryPreview dans index.css)
const H = 220 // hauteur estimée, pour ne pas sortir de l'écran

export function EntryPreview({ entry, x, y }: { entry: Entry; x: number; y: number }) {
  const info = typeInfo(entry.type)
  // Les deux premiers champs remplis de la fiche
  const fields = FIELDS[entry.type].filter(([key]) => entry.fields[key]?.trim()).slice(0, 2)
  // Sous le pointeur, décalée ; au-dessus s'il n'y a pas la place en bas.
  const left = Math.max(12, Math.min(x + 12, window.innerWidth - W - 12))
  const top = y + 20 + H > window.innerHeight ? Math.max(12, y - H - 12) : y + 20
  return (
    <div className="entryPreview" style={{ left, top }} role="tooltip">
      <header>
        {entry.image ? (
          <img src={entry.image} alt="" />
        ) : (
          <span className="ini" style={{ background: info.color }}>{initials(entry.name)}</span>
        )}
        <div style={{ minWidth: 0 }}>
          <span className="type" style={{ color: info.color }}>{info.one}</span>
          <b>{entry.name}</b>
        </div>
      </header>
      {fields.length > 0 && (
        <dl>
          {fields.map(([key, label]) => (
            <div key={key}>
              <dt>{t(label)}</dt>
              <dd>{entry.fields[key].trim()}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="epHint">{t('Ctrl+clic pour ouvrir la fiche')}</p>
    </div>
  )
}
