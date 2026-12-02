// Le carnet d'idées : Ctrl+K ouvre une petite fenêtre, tu tapes ton idée,
// Entrée l'enregistre, et tu retournes à ton texte. Rien d'autre ne bouge.

import { useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import { locale, t } from '../lib/i18n'

type Props = { api: LibraryApi; onClose: () => void; onDone: (msg: string) => void }

export function IdeasOverlay({ api, onClose, onDone }: Props) {
  const [text, setText] = useState('')
  const { lib } = api

  // D'où vient l'idée : « Roman · Chapitre 3 »
  const origin = (projectId: string, chapterId: string) => {
    const p = lib.projects.find((x) => x.id === projectId)
    const c = p?.chapters.find((x) => x.id === chapterId)
    return [p?.name, c?.title].filter(Boolean).join(' · ')
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ideas" role="dialog" aria-label={t('Carnet d\'idées')}>
        <input
          autoFocus
          className="ideaInput"
          placeholder={t('Une idée ? Entrée pour la noter, Échap pour revenir au texte')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation() // Échap ne doit pas basculer le mode zen
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter' && text.trim()) {
              api.addIdea(text.trim())
              setText('')
              onDone(t('Idée notée.'))
              onClose()
            }
          }}
        />
        <div className="ideaList">
          {lib.ideas.length === 0 && <p className="small">{t('Ton carnet est vide. Les idées notées ici sont gardées avec tes textes.')}</p>}
          {lib.ideas.map((idea) => (
            <div className="idea" key={idea.id}>
              <div>
                <p>{idea.text}</p>
                <small>
                  {new Date(idea.createdAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} · {origin(idea.projectId, idea.chapterId)}
                </small>
              </div>
              <button className="x" aria-label={t('Supprimer l\'idée')} onClick={() => api.deleteIdea(idea.id)}>×</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
