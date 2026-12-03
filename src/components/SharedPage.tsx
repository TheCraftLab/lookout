// Un projet qu'un autre compte partage avec moi.
// En lecture seule : je lis. En écriture : j'écris dans ses chapitres ;
// chaque modification part chez son auteur 1,5 s après la dernière frappe.
// Je ne peux pas ajouter ni supprimer de chapitre : ça reste à l'auteur.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Editor } from './Editor'
import { loadShared, saveSharedChapter, type SharedProject } from '../lib/shares'
import { useChapterLock } from '../hooks/useChapterLock'
import { makeNameFinder } from '../lib/universe'
import { countWords } from '../lib/text'
import type { Entry, EntryType, FocusMode } from '../types'
import { errorText } from './AuthScreens'
import { ApiError } from '../lib/api'
import { locale, t } from '../lib/i18n'
import { useComments } from '../hooks/useComments'
import { locateQuote, threadsOf } from '../lib/comments'
import { CommentsPanel } from './Comments'

type Props = { ownerId: number; projectId: string; meId: number; focus: FocusMode; typewriter: boolean; onTyping: () => void }

export function SharedPage({ ownerId, projectId, meId, focus, typewriter, onTyping }: Props) {
  const [data, setData] = useState<SharedProject | null>(null)
  const [error, setError] = useState('')
  const [chapterId, setChapterId] = useState('')
  const [draft, setDraft] = useState<string | null>(null) // ce que je tape, pas encore envoyé
  const [state, setState] = useState<'saved' | 'pending' | 'error' | 'refused'>('saved')
  const draftRef = useRef(draft)
  draftRef.current = draft

  const load = async () => {
    try {
      const d = await loadShared(ownerId, projectId)
      setData(d)
      setChapterId((c) => c || d.project.chapters[0]?.id || '')
      setError('')
    } catch (e) {
      setError(errorText(e))
    }
  }
  // Au départ, puis toutes les 20 s quand je n'écris pas : on voit ce que l'autre a changé.
  useEffect(() => {
    void load()
    const id = setInterval(() => draftRef.current === null && void load(), 20_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, projectId])

  const canWrite = data?.mode === 'write'
  const { holder, typing } = useChapterLock(canWrite && chapterId ? { ownerId, projectId, chapterId } : null)
  const readOnly = !canWrite || Boolean(holder)

  const chapter = data?.project.chapters.find((c) => c.id === chapterId)
  const content = draft ?? chapter?.content ?? ''

  // Envoi 1,5 s après la dernière frappe
  useEffect(() => {
    if (draft === null || !chapter) return
    setState('pending')
    const id = setTimeout(async () => {
      try {
        const r = await saveSharedChapter(ownerId, projectId, chapter.id, draft)
        setData((d) => d && { ...d, project: { ...d.project, chapters: d.project.chapters.map((c) => (c.id === chapter.id ? { ...c, content: draft, updatedAt: r.updatedAt } : c)) } })
        // Si j'ai retapé pendant l'envoi, on garde ma frappe : elle repartira.
        if (draftRef.current === draft) {
          setDraft(null)
          setState('saved')
        }
      } catch (e) {
        if (e instanceof ApiError && (e.status === 423 || e.status === 403)) {
          // Refusé : quelqu'un d'autre écrit (ou je n'ai plus le droit). Mon
          // brouillon part d'un texte périmé : on le jette et on recharge, sinon
          // il écraserait plus tard ce que l'autre a écrit entre-temps.
          setDraft(null)
          setState('refused')
          void load()
        } else setState('error')
      }
    }, 1500)
    return () => clearTimeout(id)
    // load ne dépend que d'ownerId et projectId, déjà listés
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, chapter, ownerId, projectId])

  // Les noms des fiches de l'auteur sont reconnus dans le texte.
  const entries = useMemo(
    () => (data?.entries ?? []).map((e) => ({ ...e, type: e.type as EntryType, fields: {}, relations: [], image: '', date: '', updatedAt: 0 }) as Entry),
    [data?.entries],
  )
  const findNames = useMemo(() => makeNameFinder(entries), [entries])
  // Commentaires (#21) : je peux commenter un passage, même en lecture seule.
  const { comments, reload: reloadComments } = useComments({ ownerId, projectId })
  const threads = useMemo(() => threadsOf(comments, chapterId), [comments, chapterId])
  const [sel, setSel] = useState<{ quote: string; pos: number } | null>(null)
  // Une sélection ne suit pas d'un chapitre à l'autre.
  useEffect(() => setSel(null), [chapterId])
  const [activeComment, setActiveComment] = useState<number | null>(null)
  const [selectRequest, setSelectRequest] = useState<{ start: number; end: number; key: number } | null>(null)
  const commentRanges = useMemo(
    () =>
      threads
        .filter((th) => !th.root.resolved)
        .map((th) => ({ th, r: locateQuote(content, th.root.quote, th.root.pos) }))
        .filter((x) => x.r)
        .map((x) => ({ ...x.r!, cls: 'hl k-commentaire' })),
    [threads, content],
  )
  const ranges = useMemo(
    () => [...findNames(content).map((m) => ({ start: m.start, end: m.end, cls: 'nm' })), ...commentRanges],
    [findNames, content, commentRanges],
  )

  if (error) return <div className="page"><p className="formError">{error}</p></div>
  if (!data) return <div className="page"><p className="small">{t('Chargement…')}</p></div>

  return (
    <div className="sharedPage">
      <aside className="sharedChapters">
        <p className="proj">{data.project.name}</p>
        <p className="meta">{t('Partagé par {name}', { name: data.ownerName })} · {data.mode === 'write' ? t('lecture et écriture') : t('lecture seule')}</p>
        <ul className="chapters">
          {data.project.chapters.map((c) => (
            <li key={c.id} className={c.id === chapterId ? 'on' : ''}>
              <button className="chap" disabled={draft !== null} onClick={() => setChapterId(c.id)}>
                <span>{c.title}</span>
                <span className="n">{countWords(c.content).toLocaleString(locale())}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="sharedMain">
        <p className={`sharedBar${readOnly ? ' ro' : ''}`} role="status">
          {!canWrite
            ? t('Lecture seule : {name} t\'a partagé ce projet pour que tu le lises.', { name: data.ownerName })
            : holder
              ? t('{name} écrit dans ce chapitre en ce moment : il est en lecture seule pour toi.', { name: holder })
              : state === 'pending' ? t('Enregistrement…') : state === 'refused' ? t('Ta dernière frappe n\'a pas été gardée : quelqu\'un d\'autre écrivait déjà dans ce chapitre.') : state === 'error' ? t('Envoi impossible pour l\'instant, on réessaie à la prochaine frappe.') : t('Tes modifications partent chez {name}.', { name: data.ownerName })}
        </p>
        {chapter && (
          <Editor
            key={chapter.id + (readOnly ? ':ro' : '')}
            content={content}
            focus={readOnly ? 'aucun' : focus}
            typewriter={typewriter}
            readOnly={readOnly}
            onChange={(v) => {
              if (readOnly) return
              typing()
              setDraft(v)
            }}
            onTyping={onTyping}
            extraRanges={ranges}
            selectRequest={selectRequest}
            onSelectionChange={(start, end) => setSel(end > start ? { quote: content.slice(start, end).slice(0, 500), pos: start } : null)}
          />
        )}
      </div>
      {chapter && (
        <CommentsPanel
          ownerId={ownerId}
          projectId={projectId}
          chapterId={chapter.id}
          meId={meId}
          isOwner={false}
          threads={threads}
          activeId={activeComment}
          selection={sel}
          onPick={(id) => {
            setActiveComment(id)
            const th = threads.find((x) => x.root.id === id)
            const r = th && locateQuote(content, th.root.quote, th.root.pos)
            if (r) setSelectRequest({ ...r, key: Date.now() })
          }}
          onChanged={() => void reloadComments()}
        />
      )}
    </div>
  )
}
