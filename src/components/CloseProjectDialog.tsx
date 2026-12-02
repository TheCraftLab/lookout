// La fenêtre qui s'ouvre avec la croix d'un projet : archiver, supprimer
// pour de bon, ou annuler.
//
// Supprimer est volontairement plus long : il faut retaper le nom du projet,
// et le serveur garde d'abord une copie du compte, au cas où.

import { useState } from 'react'
import type { Project } from '../types'
import { api } from '../lib/api'
import { t } from '../lib/i18n'

type Props = { project: Project; onArchive: () => void; onDelete: () => void; onCancel: () => void }

export function CloseProjectDialog({ project, onArchive, onDelete, onCancel }: Props) {
  const [step, setStep] = useState<'choose' | 'delete'>('choose')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const confirmDelete = async () => {
    setBusy(true)
    setError('')
    try {
      await api('/api/me/safety-copy', 'POST', {})
      onDelete()
    } catch {
      setError(t('Le serveur ne répond pas : la copie de sécurité n\'a pas pu être faite, rien n\'a été supprimé.'))
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('Fermer le projet {name}', { name: project.name })}
        onKeyDown={(e) => {
          e.stopPropagation() // Échap ne doit pas basculer le mode zen
          if (e.key === 'Escape') onCancel()
        }}
      >
        <h2>{t('Fermer « {name} » ?', { name: project.name })}</h2>
        {step === 'choose' ? (
          <>
            {!project.archived && (
              <p>{t('Archiver range le projet dans « Projets archivés », en bas de la liste. Rien n\'est perdu, tu peux le rouvrir quand tu veux.')}</p>
            )}
            <p className="small">{t('Les fiches de l\'univers ne sont jamais supprimées : d\'autres projets peuvent s\'en servir.')}</p>
            <div className="dialogBtns">
              {!project.archived && <button className="primary" autoFocus onClick={onArchive}>{t('Archiver')}</button>}
              <button className="danger" onClick={() => setStep('delete')}>{t('Supprimer définitivement…')}</button>
              <button onClick={onCancel} autoFocus={project.archived}>{t('Annuler')}</button>
            </div>
          </>
        ) : (
          <>
            <p>{t('Le projet et tous ses chapitres seront supprimés. Une copie de ton compte est gardée sur le serveur juste avant.')}</p>
            <label className="small" htmlFor="del-name">{t('Pour confirmer, tape le nom du projet : {name}', { name: project.name })}</label>
            <input id="del-name" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
            {error && <p className="formError">{error}</p>}
            <div className="dialogBtns">
              <button className="danger" disabled={typed.trim() !== project.name.trim() || busy} onClick={confirmDelete}>
                {busy ? t('Copie de sécurité…') : t('Supprimer pour de bon')}
              </button>
              <button onClick={onCancel}>{t('Annuler')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
