// L'énoncé d'un exercice, épinglé au-dessus du texte : point de départ,
// contraintes à cocher, ce qu'on veut travailler, et où on en est.
// Un clic sur le titre le replie en une seule ligne (retenu dans ce navigateur).

import { useState } from 'react'
import type { Project } from '../types'
import { daysLabel, exerciseProgress } from '../lib/exercise'
import { locale, t } from '../lib/i18n'

type Props = { project: Project; onToggle: (constraintId: string) => void; onEdit: () => void }

const KEY = 'lookout.briefFolded'
const readFolded = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

export function BriefCard({ project, onToggle, onEdit }: Props) {
  const ex = project.exercise!
  const [folded, setFolded] = useState(readFolded)
  const open = !folded.includes(project.id)
  const flip = () =>
    setFolded((f) => {
      const next = open ? [...f, project.id] : f.filter((x) => x !== project.id)
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* navigateur privé : tant pis */
      }
      return next
    })
  const pr = exerciseProgress(project)
  const doneCount = ex.constraints.filter((c) => c.done).length
  const n = (x: number) => x.toLocaleString(locale())

  return (
    <section className={`brief${open ? ' open' : ''}`} aria-label={t('Énoncé de l\'exercice')}>
      <div className="briefHead">
        <button className="briefTitle" aria-expanded={open} onClick={flip}>
          <span className="briefName">{t('Exercice : {name}', { name: project.name })}</span>
          <span className="briefMeta">
            {ex.constraints.length > 0 && <span>{t('{n} / {total} contraintes', { n: doneCount, total: ex.constraints.length })}</span>}
            {pr.goal > 0 && (
              <span className="briefBar">
                {n(pr.words)} / {n(pr.goal)}
                <i><b style={{ width: `${pr.pct}%` }} /></i>
              </span>
            )}
            {pr.daysLeft !== null && <span>{daysLabel(pr.daysLeft)}</span>}
            <span aria-hidden="true">{open ? '▴' : '▾'}</span>
          </span>
        </button>
        {open && <button className="linkBtn" onClick={onEdit}>{t('Modifier')}</button>}
      </div>
      {open && (
        <div className="briefBody">
          <div>
            {ex.premise && (
              <>
                <h4>{t('Point de départ')}</h4>
                <p>{ex.premise}</p>
              </>
            )}
            {ex.work && (
              <>
                <h4>{t('À travailler')}</h4>
                <p>{ex.work}</p>
              </>
            )}
            {pr.perDay > 0 && <p className="small">{t('Pour finir à temps : {n} mots par jour.', { n: n(pr.perDay) })}</p>}
          </div>
          {ex.constraints.length > 0 && (
            <div>
              <h4>{t('Contraintes')}</h4>
              <ul className="briefChecks">
                {ex.constraints.map((c) => (
                  <li key={c.id}>
                    <label className={c.done ? 'done' : ''}>
                      <input type="checkbox" checked={c.done} onChange={() => onToggle(c.id)} />
                      <span>{c.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
