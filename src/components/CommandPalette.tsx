// La palette de commandes (Ctrl+P) : toutes les actions de Lookout au même
// endroit. On tape quelques lettres, la liste se filtre, Entrée lance.
// Les accents et les majuscules ne comptent pas : « theme » trouve « Thème ».

import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../lib/i18n'
import { IconSearch } from './Icons'
import { filterCommands, type Command } from '../lib/commands'

type Props = { commands: Command[]; onClose: () => void }

export function CommandPalette({ commands, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const hits = useMemo(() => filterCommands(commands, query), [commands, query])
  const listRef = useRef<HTMLDivElement>(null)

  // La commande choisie reste visible quand on descend avec les flèches.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const run = (c: Command | undefined) => {
    if (!c) return
    onClose()
    c.run()
  }

  // Les groupes, dans l'ordre où ils apparaissent
  const groups: string[] = []
  for (const c of hits) if (!groups.includes(c.group)) groups.push(c.group)

  return (
    <div className="overlay palShade" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={t('Palette de commandes')}>
        <div className="palSearch">
          <IconSearch />
          <input
            autoFocus
            value={query}
            placeholder={t('Que veux-tu faire ? (renommer, exporter, thème…)')}
            aria-label={t('Chercher une commande')}
            role="combobox"
            aria-expanded="true"
            aria-controls="palList"
            aria-activedescendant={hits[index] ? `pal-${hits[index].id}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(0)
            }}
            onKeyDown={(e) => {
              e.stopPropagation() // ces touches sont pour la palette, pas pour le mode zen
              if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p')) {
                e.preventDefault()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(hits.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                run(hits[index])
              }
            }}
          />
          <kbd>{t('Échap')}</kbd>
        </div>
        <div className="palList" id="palList" role="listbox" ref={listRef}>
          {groups.map((g) => (
            <div key={g} role="group" aria-label={g}>
              <div className="palGroup">{g}</div>
              {hits.filter((c) => c.group === g).map((c) => {
                const i = hits.indexOf(c)
                return (
                  <button
                    key={c.id}
                    id={`pal-${c.id}`}
                    role="option"
                    aria-selected={i === index}
                    className="palItem"
                    tabIndex={-1}
                    onMouseMove={() => setIndex(i)}
                    onClick={() => run(c)}
                  >
                    <span className="palLabel">{c.label}</span>
                    {c.hint && <span className="palHint">{c.hint}</span>}
                    {c.keys && <kbd>{c.keys}</kbd>}
                  </button>
                )
              })}
            </div>
          ))}
          {hits.length === 0 && <p className="palEmpty">{t('Aucune commande ne correspond.')}</p>}
        </div>
        <div className="palFoot">
          <span>{t('↑ ↓ pour choisir')}</span>
          <span>{t('Entrée pour lancer')}</span>
          <span>{t('Ctrl+P pour fermer')}</span>
        </div>
      </div>
    </div>
  )
}
