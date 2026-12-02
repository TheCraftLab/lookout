// Partager le projet en cours avec un autre compte de ce serveur.

import { useEffect, useState } from 'react'
import type { Project } from '../types'
import { directory, myShares, share, unshare, type DirectoryUser, type MyShare, type ShareMode } from '../lib/shares'
import { errorText } from './AuthScreens'
import { t } from '../lib/i18n'

type Props = { project: Project; onClose: () => void; onChanged: () => void }

export function ShareDialog({ project, onClose, onChanged }: Props) {
  const [users, setUsers] = useState<DirectoryUser[] | null>(null)
  const [shares, setShares] = useState<MyShare[]>([])
  const [target, setTarget] = useState('')
  const [mode, setMode] = useState<ShareMode>('read')
  const [error, setError] = useState('')

  const reload = async () => setShares((await myShares()).filter((s) => s.projectId === project.id))
  useEffect(() => {
    directory().then(setUsers, () => setUsers([]))
    void reload().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id])

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      await reload()
      onChanged()
    } catch (e) {
      setError(errorText(e))
    }
  }
  const free = (users ?? []).filter((u) => !shares.some((s) => s.targetId === u.id))
  const modeLabel = (m: ShareMode) => (m === 'write' ? t('Lecture et écriture') : t('Lecture seule'))

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={t('Partager « {name} »', { name: project.name })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}>
        <h2>{t('Partager « {name} »', { name: project.name })}</h2>
        <p className="small">{t('Avec un autre compte de ce serveur. En écriture, quand l\'un écrit dans un chapitre, ce chapitre est en lecture seule pour l\'autre.')}</p>
        {shares.length > 0 && (
          <ul className="shareList">
            {shares.map((s) => (
              <li key={s.targetId}>
                <b>{s.name}</b>
                <select value={s.mode} onChange={(e) => void run(() => share(project.id, s.targetId, e.target.value as ShareMode))} aria-label={t('Droits de {name}', { name: s.name })}>
                  <option value="read">{modeLabel('read')}</option>
                  <option value="write">{modeLabel('write')}</option>
                </select>
                <button className="x" onClick={() => void run(() => unshare(project.id, s.targetId))} aria-label={t('Ne plus partager avec {name}', { name: s.name })}>×</button>
              </li>
            ))}
          </ul>
        )}
        {users === null ? (
          <p className="small">{t('Chargement…')}</p>
        ) : free.length === 0 ? (
          <p className="small">{shares.length ? t('Le projet est partagé avec tous les comptes.') : t('Il n\'y a pas d\'autre compte sur ce serveur. L\'admin peut en créer dans Administration > Comptes.')}</p>
        ) : (
          <div className="shareAdd">
            <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t('Compte')}>
              <option value="">{t('Choisir un compte…')}</option>
              {free.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.login})</option>)}
            </select>
            <select value={mode} onChange={(e) => setMode(e.target.value as ShareMode)} aria-label={t('Droits')}>
              <option value="read">{modeLabel('read')}</option>
              <option value="write">{modeLabel('write')}</option>
            </select>
          </div>
        )}
        {error && <p className="formError">{error}</p>}
        <div className="dialogBtns">
          {free.length > 0 && (
            <button className="primary" disabled={!target} onClick={() => void run(async () => { await share(project.id, Number(target), mode); setTarget('') })}>{t('Partager')}</button>
          )}
          <button onClick={onClose}>{t('Fermer')}</button>
        </div>
      </div>
    </div>
  )
}
