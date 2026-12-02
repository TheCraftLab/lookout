// La fenêtre « Nouvel exercice » (ou « Modifier l'énoncé ») : titre, point de
// départ, contraintes (une par ligne), objectif de mots, date limite, et ce
// qu'on veut travailler.

import { useState } from 'react'
import type { Project } from '../types'
import { t } from '../lib/i18n'

export type ExerciseForm = { title: string; premise: string; constraints: string[]; work: string; words: number; deadline: string }

type Props = {
  project?: Project // absent : nouvel exercice
  onSave: (f: ExerciseForm) => void
  onCancel: () => void
}

export function ExerciseDialog({ project, onSave, onCancel }: Props) {
  const ex = project?.exercise
  const [title, setTitle] = useState(project?.name ?? '')
  const [premise, setPremise] = useState(ex?.premise ?? '')
  const [constraints, setConstraints] = useState((ex?.constraints ?? []).map((c) => c.text).join('\n'))
  const [work, setWork] = useState(ex?.work ?? '')
  const [words, setWords] = useState(project?.goal.words ? String(project.goal.words) : '')
  const [deadline, setDeadline] = useState(project?.goal.deadline ?? '')
  const isNew = !project
  const heading = isNew ? t('Nouvel exercice') : ex ? t('Modifier l\'énoncé') : t('Faire de ce projet un exercice')

  const save = () =>
    onSave({
      title,
      premise,
      constraints: constraints.split('\n'),
      work,
      words: Math.max(0, parseInt(words.replace(/\s/g, ''), 10) || 0),
      deadline,
    })

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        className="dialog exerciseDialog"
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
        onKeyDown={(e) => {
          e.stopPropagation() // Échap ne doit pas basculer le mode zen
          if (e.key === 'Escape') onCancel()
        }}
      >
        <h2>{heading}</h2>
        <label className="lbl">
          {t('Titre')}
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('L\'escalier')} />
        </label>
        <label className="lbl">
          {t('Point de départ')}
          <textarea rows={3} value={premise} onChange={(e) => setPremise(e.target.value)} placeholder={t('Quelqu\'un descend un escalier qui ne finit pas…')} />
        </label>
        <label className="lbl">
          {t('Contraintes (une par ligne)')}
          <textarea rows={4} value={constraints} onChange={(e) => setConstraints(e.target.value)} placeholder={t('Un seul lieu\nÀ la première personne\nPas de dialogue avant la moitié')} />
        </label>
        <div className="exRow">
          <label className="lbl">
            {t('Objectif de mots')}
            <input inputMode="numeric" value={words} onChange={(e) => setWords(e.target.value)} placeholder="4000" />
          </label>
          <label className="lbl">
            {t('Pour le')}
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </label>
        </div>
        <label className="lbl">
          {t('À travailler')}
          <input value={work} onChange={(e) => setWork(e.target.value)} placeholder={t('La tension, les descriptions par les sens')} />
        </label>
        {isNew && <p className="small">{t('Lookout crée un projet avec un premier chapitre, et l\'énoncé au-dessus du texte.')}</p>}
        <div className="dialogBtns">
          <button type="submit" className="primary">{isNew ? t('Créer l\'exercice') : t('Enregistrer')}</button>
          <button type="button" onClick={onCancel}>{t('Annuler')}</button>
        </div>
      </form>
    </div>
  )
}
