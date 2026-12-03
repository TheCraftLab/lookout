// Les commentaires d'un relecteur (#21), dans un panneau à droite.
// Le même panneau sert à l'auteur (dans son éditeur) et au relecteur (sur la
// page du projet partagé) : chacun voit les fils, répond, règle.

import { useState } from 'react'
import { addComment, deleteComment, replyComment, resolveComment, type Thread } from '../lib/comments'
import { errorText } from './AuthScreens'
import { locale, t } from '../lib/i18n'

type Props = {
  ownerId: number
  projectId: string
  chapterId: string
  meId: number
  isOwner: boolean
  threads: Thread[]
  activeId: number | null
  selection: { quote: string; pos: number } | null // le passage sélectionné, pour un nouveau commentaire
  onPick: (id: number) => void // montrer le passage dans le texte
  onChanged: () => void // recharger après un changement
  onClose?: () => void
}

const stop = (e: React.KeyboardEvent) => e.stopPropagation()
const when = (ms: number) => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const short = (q: string) => (q.length > 90 ? q.slice(0, 90) + '…' : q)

export function CommentsPanel({ ownerId, projectId, chapterId, meId, isOwner, threads, activeId, selection, onPick, onChanged, onClose }: Props) {
  const [draft, setDraft] = useState('')
  const [writing, setWriting] = useState<{ quote: string; pos: number } | null>(null)
  const [replies, setReplies] = useState<Record<number, string>>({})
  const [showResolved, setShowResolved] = useState(false)
  const [error, setError] = useState('')

  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
      onChanged()
    } catch (e) {
      setError(errorText(e))
    }
  }
  const open = threads.filter((th) => !th.root.resolved)
  const done = threads.filter((th) => th.root.resolved)
  const canManage = (authorId: number | null) => isOwner || authorId === meId

  const thread = ({ root, replies: rs }: Thread) => (
    <div key={root.id} className={`noteCard k-commentaire cmtThread${activeId === root.id ? ' on' : ''}${root.resolved ? ' resolved' : ''}`} data-comment={root.id}>
      <button className="quote" onClick={() => onPick(root.id)} title={t('Voir le passage')}>{t('« {quote} »', { quote: short(root.quote) })}</button>
      {[root, ...rs].map((c) => (
        <div key={c.id} className="cmt">
          <div className="cmtHead"><b>{c.authorName || t('Compte supprimé')}</b> <span className="small">{when(c.createdAt)}</span></div>
          <p>{c.text}</p>
        </div>
      ))}
      <textarea
        rows={1}
        value={replies[root.id] ?? ''}
        placeholder={t('Répondre…')}
        aria-label={t('Répondre')}
        onChange={(e) => setReplies({ ...replies, [root.id]: e.target.value })}
        onKeyDown={stop}
      />
      <div className="noteBottom">
        {(replies[root.id] ?? '').trim() && (
          <button className="chip primary" onClick={() => void run(async () => { await replyComment(ownerId, projectId, root.id, replies[root.id]); setReplies({ ...replies, [root.id]: '' }) })}>{t('Répondre')}</button>
        )}
        {canManage(root.authorId) && (
          <button className="chip" onClick={() => void run(() => resolveComment(ownerId, projectId, root.id, !root.resolved))}>{root.resolved ? t('Rouvrir') : t('Marquer comme réglé')}</button>
        )}
        {canManage(root.authorId) && (
          <button className="x" aria-label={t('Supprimer le commentaire')} onClick={() => void run(() => deleteComment(ownerId, projectId, root.id))}>×</button>
        )}
      </div>
    </div>
  )

  return (
    <aside className="drawer notes comments" aria-label={t('Commentaires')}>
      <div className="drawerHead">
        <b>{t('Commentaires')}</b>
        {onClose && <button className="x" onClick={onClose} aria-label={t('Fermer le panneau')}>×</button>}
      </div>
      {writing ? (
        <div className="noteCard k-commentaire">
          <span className="quote">{t('« {quote} »', { quote: short(writing.quote) })}</span>
          <textarea rows={3} autoFocus value={draft} placeholder={t('Ton commentaire')} aria-label={t('Ton commentaire')} onChange={(e) => setDraft(e.target.value)} onKeyDown={stop} />
          <div className="noteBottom">
            <button
              className="chip primary"
              disabled={!draft.trim()}
              onClick={() => void run(async () => {
                await addComment(ownerId, projectId, { chapterId, quote: writing.quote, pos: writing.pos, text: draft })
                setDraft('')
                setWriting(null)
              })}
            >
              {t('Envoyer')}
            </button>
            <button className="chip" onClick={() => setWriting(null)}>{t('Annuler')}</button>
          </div>
        </div>
      ) : (
        <>
          <button className="chip primary" disabled={!selection} onClick={() => selection && setWriting(selection)}>{t('+ Commenter la sélection')}</button>
          <p className="small">{t('Sélectionne un passage du texte, puis clique ici.')}</p>
        </>
      )}
      {error && <p className="formError" role="alert">{error}</p>}
      {threads.length === 0 && <p className="small">{t('Aucun commentaire dans ce chapitre.')}</p>}
      {open.map(thread)}
      {done.length > 0 && (
        <>
          <button className="sec linkBtn" onClick={() => setShowResolved(!showResolved)}>{t('Réglés ({n})', { n: done.length })} {showResolved ? '▾' : '▸'}</button>
          {showResolved && done.map(thread)}
        </>
      )}
    </aside>
  )
}
