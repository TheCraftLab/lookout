// Les panneaux qui s'ouvrent depuis la barre du haut :
// Exporter, Importer, Versions, Séance (minuteur et ambiance), Réglages.

import { FLAGS, setFlag, useCanTest, useFlag, type Flag } from '../lib/flags'
import { useEffect, useMemo, useState } from 'react'
import type { LibraryApi } from '../hooks/useLibrary'
import type { FocusMode, Sound } from '../types'
import { addSound, insideClaude, listSounds, removeSound, youtubeEmbed, type SoundFile } from '../lib/sounds'
import { buildExport, downloadFile, IMPORT_EXTENSIONS, readImport, type ExportFormat, type ExportScope } from '../lib/files'
import { addVersion, listVersions, type Version } from '../lib/versions'
import { diffStats, diffText } from '../lib/diff'
import { countWords } from '../lib/text'
import { formatClock } from '../hooks/useSession'
import { locale, t } from '../lib/i18n'
import { ApiError } from '../lib/api'

export type PanelName = 'export' | 'import' | 'versions' | 'session' | 'settings' | null

// Une rangée de boutons où un seul est choisi (comme des boutons radio).
function Choice<T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} role="radio" aria-checked={v === value} className={`chip${v === value ? ' on' : ''}`} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

// Un interrupteur marche / arrêt, pour les réglages qui ne sont que oui ou non.
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={`toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)}>
      <span className="knob" />
    </button>
  )
}

export function ExportPanel({ api }: { api: LibraryApi }) {
  const [scope, setScope] = useState<ExportScope>('project')
  const [format, setFormat] = useState<ExportFormat>('docx')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const name = scope === 'chapter' ? `${api.project.name} - ${api.chapter.title}` : api.project.name

  return (
    <div className="panel">
      <h4>{t('Exporter')}</h4>
      <div className="row"><span>{t('Quoi')}</span><Choice options={[['chapter', t('Ce chapitre')], ['project', t('Tout le projet')]]} value={scope} onChange={setScope} /></div>
      <div className="row">
        <span>{t('Format')}</span>
        <Choice<ExportFormat> options={[['txt', '.txt'], ['md', '.md'], ['docx', '.docx'], ['pdf', '.pdf'], ['html', '.html'], ['epub', '.epub']]} value={format} onChange={setFormat} />
      </div>
      <p className="small">{format === 'epub' ? t('Pour te relire sur téléphone ou liseuse : chaque chapitre est une entrée de la table des matières.') : t('Chaque chapitre commence sur une nouvelle page en .docx et .pdf.')}</p>
      <button
        className="pbtn"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setMsg('')
          try {
            const { filename, data } = await buildExport(api.project, api.chapter, scope, format)
            const r = await downloadFile(filename, data)
            setMsg(r === 'ok' ? t('« {filename} » prêt.', { filename }) : t('Téléchargement annulé.'))
          } catch {
            setMsg(t('L\'export a échoué.'))
          }
          setBusy(false)
        }}
      >
        {busy ? t('Préparation…') : t('Exporter « {name}.{format} »', { name, format })}
      </button>
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  )
}

export function ImportPanel({ api, onDone }: { api: LibraryApi; onDone: () => void }) {
  const [split, setSplit] = useState<'yes' | 'no'>('yes')
  const [target, setTarget] = useState<'chapter' | 'project'>('chapter')
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)

  const handle = async (file: File | undefined) => {
    if (!file) return
    if (!IMPORT_EXTENSIONS.test(file.name)) {
      setError(t('Formats acceptés : .txt, .md et .docx.'))
      return
    }
    try {
      const chapters = await readImport(file, split === 'yes')
      if (target === 'project') api.addProject(file.name.replace(IMPORT_EXTENSIONS, ''), chapters)
      else api.importChapters(chapters)
      onDone()
    } catch {
      setError(t('Impossible de lire ce fichier. Il est peut-être abîmé.'))
    }
  }

  return (
    <div className="panel">
      <h4>{t('Importer')}</h4>
      <label
        className={`drop${drag ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]) }}
      >
        {t('Glisse un fichier .txt, .md ou .docx ici, ou clique pour le choisir')}
        <input type="file" accept=".txt,.md,.markdown,.docx" onChange={(e) => handle(e.target.files?.[0])} />
      </label>
      <div className="row"><span>{t('Ajouter comme')}</span><Choice options={[['chapter', t('Chapitres')], ['project', t('Nouveau projet')]]} value={target} onChange={setTarget} /></div>
      <div className="row"><span>{t('Découper aux titres #')}</span><Choice options={[['yes', t('Oui')], ['no', t('Non')]]} value={split} onChange={setSplit} /></div>
      {error && <p className="small err" role="alert">{error}</p>}
    </div>
  )
}

export function VersionsPanel({ api }: { api: LibraryApi }) {
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [preview, setPreview] = useState<Version | null>(null)
  const [confirm, setConfirm] = useState<number | null>(null)
  // Comparer (#22) : deux côtés, chacun une version (son id) ou « now », le texte actuel.
  const [compare, setCompare] = useState<{ from: number | 'now'; to: number | 'now' } | null>(null)
  const chapter = api.chapter

  useEffect(() => {
    listVersions(chapter.id).then(setVersions)
  }, [chapter.id])

  const fmt = (t: number) =>
    new Date(t).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

  const restore = async (v: Version) => {
    // On garde d'abord une copie du texte actuel : rien n'est jamais perdu.
    await addVersion({ chapterId: chapter.id, content: chapter.content, words: countWords(chapter.content), source: 'avant restauration' })
    api.restoreContent(chapter.id, v.content)
    setPreview(null)
    setConfirm(null)
    setVersions(await listVersions(chapter.id))
  }

  return (
    <div className="panel wide">
      <h4>{t('Versions de « {title} »', { title: chapter.title })}</h4>
      {versions === null && <p className="small">{t('Chargement…')}</p>}
      {versions?.length === 0 && (
        <p className="small">{t('Aucune version pour l\'instant. Une copie est faite toutes les 5 minutes pendant que tu écris, et à chaque Ctrl+S.')}</p>
      )}
      {compare && versions ? (
        <Compare versions={versions} current={chapter.content} value={compare} onChange={setCompare} fmt={fmt} onBack={() => setCompare(null)} />
      ) : preview ? (
        <>
          <p className="small">{fmt(preview.createdAt)} · {preview.words} {t('mots (')}{diffLabel(preview.words, countWords(chapter.content))})</p>
          <pre className="preview">{preview.content}</pre>
          <div className="chips" style={{ marginTop: 10 }}>
            <button className="chip" onClick={() => setPreview(null)}>{t('Retour')}</button>
            <button className="chip on" onClick={() => restore(preview)}>{t('Restaurer cette version')}</button>
          </div>
        </>
      ) : (
        <ul className="versions">
          <li className="cur"><i /><div><b>{t('Maintenant')}</b><span>{countWords(chapter.content)} {t('mots')}</span></div></li>
          {versions?.map((v) => (
            <li key={v.id}>
              <i />
              <div>
                <b>{fmt(v.createdAt)}</b>
                <span>{v.words} {t('mots ·')} {t(v.source)}</span>
              </div>
              <div className="vact">
                <button className="chip" onClick={() => setPreview(v)}>{t('Voir')}</button>
                <button className="chip" onClick={() => setCompare({ from: v.id ?? 'now', to: 'now' })}>{t('Comparer')}</button>
                {confirm === v.id ? (
                  <button className="chip on" onClick={() => restore(v)}>{t('Confirmer')}</button>
                ) : (
                  <button className="chip" onClick={() => setConfirm(v.id ?? null)}>{t('Restaurer')}</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Deux versions côte à côte, fondues en un seul texte : retiré barré, ajouté surligné.
function Compare({ versions, current, value, onChange, fmt, onBack }: {
  versions: Version[]
  current: string
  value: { from: number | 'now'; to: number | 'now' }
  onChange: (v: { from: number | 'now'; to: number | 'now' }) => void
  fmt: (t: number) => string
  onBack: () => void
}) {
  const text = (id: number | 'now') => (id === 'now' ? current : versions.find((v) => v.id === id)?.content ?? '')
  const parts = useMemo(() => diffText(text(value.from), text(value.to)), [value.from, value.to, current, versions]) // eslint-disable-line react-hooks/exhaustive-deps
  const { added, removed } = diffStats(parts)
  const pick = (side: 'from' | 'to', label: string) => (
    <label className="field">
      {label}
      <select value={String(value[side])} onChange={(e) => onChange({ ...value, [side]: e.target.value === 'now' ? 'now' : Number(e.target.value) })}>
        <option value="now">{t('Maintenant')}</option>
        {versions.map((v) => <option key={v.id} value={String(v.id)}>{fmt(v.createdAt)} · {v.words} {t('mots')}</option>)}
      </select>
    </label>
  )
  return (
    <>
      <div className="cmpPick">
        {pick('from', t('Avant'))}
        {pick('to', t('Après'))}
      </div>
      <p className="small cmpStats">
        {added === 0 && removed === 0 ? t('Aucune différence.') : <><ins>{t('+{n} mots', { n: added })}</ins> <del>{t('−{n} mots', { n: removed })}</del></>}
      </p>
      <div className="preview diff" aria-label={t('Différences')}>
        {parts.map((p, i) => (p.kind === 'add' ? <ins key={i}>{p.text}</ins> : p.kind === 'del' ? <del key={i}>{p.text}</del> : <span key={i}>{p.text}</span>))}
      </div>
      <div className="chips" style={{ marginTop: 10 }}>
        <button className="chip" onClick={onBack}>{t('Retour')}</button>
      </div>
    </>
  )
}

function diffLabel(old: number, now: number): string {
  const d = now - old
  if (d === 0) return t('même longueur qu\'aujourd\'hui')
  return d > 0 ? t('{d} mots de moins que maintenant', { d }) : t('{n} mots de plus que maintenant', { n: -d })
}

type SessionApi = {
  running: boolean
  seconds: number
  sessionWords: number
  start: () => void
  pause: () => void
  newSession: () => void
}

export function SessionPanel({ api, session }: { api: LibraryApi; session: SessionApi }) {
  const s = api.lib.settings
  return (
    <div className="panel">
      <h4>{t('Minuteur et ambiance')}</h4>
      <div className="clock">{formatClock(session.seconds)}</div>
      <div className="row">
        <span>{t('Durée')}</span>
        <Choice<number> options={[[15, '15 min'], [25, '25 min'], [45, '45 min'], [0, t('Libre')]]} value={s.timerMinutes} onChange={(timerMinutes) => api.setSettings({ timerMinutes })} />
      </div>
      <div className="row">
        <span>{t('Objectif')}</span>
        <Choice<number> options={[[250, '250'], [500, '500'], [1000, '1 000'], [0, t('Aucun')]]} value={s.goal} onChange={(goal) => api.setSettings({ goal })} />
      </div>
      <SoundPicker api={api} />
      <div className="row">
        <label htmlFor="vol">{t('Volume')}</label>
        <input id="vol" type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => api.setSettings({ volume: Number(e.target.value) })} />
      </div>
      <div className="chips" style={{ marginTop: 12 }}>
        {session.running ? (
          <button className="pbtn half" onClick={session.pause}>{t('Pause')}</button>
        ) : (
          <button className="pbtn half" onClick={session.start}>{t('Lancer la séance')}</button>
        )}
        <button className="chip" onClick={session.newSession}>{t('Nouvelle séance')}</button>
      </div>
      <p className="small">{t('Séance en cours :')} {session.sessionWords} {t('mots')}{s.goal > 0 ? t(' sur {goal}', { goal: s.goal }) : ''}.</p>
    </div>
  )
}

// Choix du fond sonore : silence, playlist YouTube ou un de tes fichiers.
function SoundPicker({ api }: { api: LibraryApi }) {
  const s = api.lib.settings
  const [files, setFiles] = useState<SoundFile[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listSounds().then(setFiles)
  }, [])

  const options: [Sound, string][] = [
    ['silence', t('Silence')],
    ['youtube', 'YouTube'],
    ...files.map((f): [Sound, string] => [`file:${f.id}`, f.name]),
  ]

  const onAdd = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('audio/')) {
      setError(t('Choisis un fichier audio (MP3, OGG, WAV...).'))
      return
    }
    setError('')
    setBusy(true)
    try {
      const added = await addSound(file)
      setFiles(await listSounds())
      api.setSettings({ sound: `file:${added.id}` })
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'offline'
      setError(
        code === 'too_big' ? t('Fichier trop lourd (30 Mo au plus).')
          : code === 'too_many_sounds' ? t('Plus de place pour tes sons sur le serveur. Retires-en un d\'abord.')
            : t('Envoi impossible : le serveur ne répond pas.'),
      )
    } finally {
      setBusy(false)
    }
  }

  const selectedFile = s.sound.startsWith('file:') ? files.find((f) => `file:${f.id}` === s.sound) : undefined
  const embed = youtubeEmbed(s.youtubeUrl)

  return (
    <div className="sound">
      <div className="row">
        <span>{t('Fond sonore')}</span>
        <Choice<Sound> options={options} value={s.sound} onChange={(sound) => api.setSettings({ sound })} />
      </div>
      <div className="soundTools">
        <label className="chip">
          {busy ? t('Envoi…') : t('+ Ajouter un fichier audio')}
          <input type="file" accept="audio/*" hidden onChange={(e) => onAdd(e.target.files?.[0])} />
        </label>
        {selectedFile && (
          <button
            className="chip"
            onClick={async () => {
              await removeSound(selectedFile.id)
              setFiles(await listSounds())
              api.setSettings({ sound: 'silence' })
            }}
          >
            {t('Retirer « {name} »', { name: selectedFile.name })}
          </button>
        )}
      </div>
      {error && <p className="small err">{error}</p>}
      {s.sound === 'youtube' && (
        <div className="yt">
          <input
            type="url"
            placeholder={t('Colle un lien de playlist ou de vidéo YouTube')}
            value={s.youtubeUrl}
            onChange={(e) => api.setSettings({ youtubeUrl: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
          />
          {s.youtubeUrl && !embed && <p className="small err">{t('Ce lien n\'est pas un lien YouTube reconnu.')}</p>}
          {embed && insideClaude() && (
            <p className="small">
              {t('Ici, sur claude.ai, le lecteur YouTube intégré est bloqué.')}{' '}
              <a href={s.youtubeUrl} target="_blank" rel="noreferrer">{t('Ouvre la playlist dans un onglet')}</a>{t('. Le lecteur intégré marche quand l\'appli tourne sur ton ordi.')}
            </p>
          )}
          {embed && !insideClaude() && <p className="small">{t('Le lecteur apparaît en bas à droite quand la séance tourne.')}</p>}
        </div>
      )}
      <p className="small">
        {t('Sons gratuits à télécharger :')} <a href="https://pixabay.com/sound-effects/search/rain/" target="_blank" rel="noreferrer">Pixabay</a>,{' '}
        <a href="https://freesound.org/search/?q=rain&f=license%3A%22Creative+Commons+0%22" target="_blank" rel="noreferrer">Freesound (CC0)</a>.
      </p>
    </div>
  )
}

export function SettingsPanel({ api }: { api: LibraryApi }) {
  const s = api.lib.settings
  return (
    <div className="panel">
      <h4>{t('Réglages')}</h4>
      <div className="row">
        <span>{t('Focus')}</span>
        <Choice<FocusMode> options={[['phrase', t('Phrase')], ['paragraphe', t('Paragraphe')], ['aucun', t('Aucun')]]} value={s.focus} onChange={(focus) => api.setSettings({ focus })} />
      </div>
      <div className="row">
        <span>{t('Machine à écrire')}</span>
        <Toggle on={s.typewriter} label={t('Machine à écrire')} onChange={(v) => api.setSettings({ typewriter: v })} />
      </div>
      <div className="row">
        <span>{t('Thème')}</span>
        <Choice options={[['clair', t('Clair')], ['sombre', t('Sombre')], ['systeme', t('Système')]]} value={s.theme} onChange={(theme) => api.setSettings({ theme: theme as 'clair' | 'sombre' | 'systeme' })} />
      </div>
      <p className="small">{t('Raccourcis : Échap cache ou montre les outils, Ctrl+S enregistre et crée une version.')}</p>
      <TestFlags />
    </div>
  )
}

// Fonctions en test : visibles seulement sur la bêta et les aperçus,
// jamais en prod (voir lib/flags.ts).
function TestFlags() {
  const testable = useCanTest()
  if (!testable) return null
  return (
    <>
      <h4 className="flagsHead">{t('Fonctions en test')}</h4>
      {FLAGS.length === 0 && <p className="small">{t('Aucune fonction en test pour le moment.')}</p>}
      {FLAGS.map((f) => (
        <FlagRow key={f.id} flag={f} />
      ))}
    </>
  )
}

function FlagRow({ flag }: { flag: Flag }) {
  const on = useFlag(flag.id)
  return (
    <div className="row">
      <span title={t(flag.help)}>{t(flag.label)}</span>
      <Toggle on={on} label={t(flag.label)} onChange={(v) => setFlag(flag.id, v)} />
    </div>
  )
}
