// Les pages « Mon compte » et « Administration » (comptes, sauvegardes,
// réglages de l'installation).

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, type User } from '../lib/api'
import { forgetCache } from '../lib/storage'
import { errorText, MIN_PASSWORD } from './AuthScreens'
import { getLang, locale, setLang, t } from '../lib/i18n'

export type AccountView = 'compte' | 'comptes' | 'sauvegardes' | 'installation'

type Props = {
  user: User
  page: AccountView
  onPage: (p: AccountView) => void
  onUserChange: (u: User) => void
  onImported: () => void // des projets ont été ajoutés : on recharge les textes
  notify: (msg: string) => void
}

export function AccountPages({ user, page, onPage, onUserChange, onImported, notify }: Props) {
  const admin = user.role === 'admin'
  const links: [AccountView, string][] = [
    ['compte', t('Mon compte')],
    ...(admin ? ([['comptes', t('Comptes')], ['sauvegardes', t('Sauvegardes')], ['installation', t('Réglages de l\'installation')]] as [AccountView, string][]) : []),
  ]
  return (
    <div className="acctPage">
      <nav className="acctNav" aria-label={t('Compte')}>
        {links.map(([id, label]) => (
          <button key={id} className={page === id ? 'on' : ''} onClick={() => onPage(id)}>{label}</button>
        ))}
      </nav>
      <div className="acctMain">
        {page === 'compte' && <MyAccount user={user} onUserChange={onUserChange} onImported={onImported} notify={notify} />}
        {admin && page === 'comptes' && <Users me={user} notify={notify} />}
        {admin && page === 'sauvegardes' && <Backups notify={notify} />}
        {admin && page === 'installation' && <InstallSettings notify={notify} />}
      </div>
    </div>
  )
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="acctCard">
    <h3>{title}</h3>
    {children}
  </section>
)
const stop = (e: React.KeyboardEvent) => e.stopPropagation() // Échap ne bascule pas le mode zen
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : t('jamais')
const fmtSize = (b: number) => (b > 1e6 ? t('{n} Mo', { n: (b / 1e6).toLocaleString(locale(), { maximumFractionDigits: 1 }) }) : t('{n} Ko', { n: Math.ceil(b / 1e3) }))

// ---------- Mon compte ----------

function MyAccount({ user, onUserChange, onImported, notify }: Omit<Props, 'page' | 'onPage'>) {
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState('')
  const [importMsg, setImportMsg] = useState('')

  const patch = async (body: Partial<User>) => {
    try {
      const r = await api<{ user: User }>('/api/me', 'PATCH', body)
      setLang(r.user.lang) // l'interface change de langue tout de suite
      onUserChange(r.user)
      notify(t('Enregistré.'))
    } catch (e) {
      notify(errorText(e))
    }
  }

  return (
    <>
      <h2>{t('Mon compte')}</h2>
      <p className="intro">{user.login} · {user.role === 'admin' ? t('Administrateur') : t('Auteur')}</p>
      <div className="acctGrid">
        <Card title={t('Nom et langue')}>
          <label className="field">{t('Ton nom')}<input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={stop} onBlur={() => name.trim() && name !== user.name && patch({ name })} /></label>
          <div className="seg" role="radiogroup" aria-label={t('Langue')}>
            <button type="button" role="radio" aria-checked={user.lang === 'fr'} onClick={() => patch({ lang: 'fr' })}>Français</button>
            <button type="button" role="radio" aria-checked={user.lang === 'en'} onClick={() => patch({ lang: 'en' })}>English</button>
          </div>
        </Card>
        <Card title={t('Adresse e-mail')}>
          <label className="field">
            {t('Pour recevoir un lien si tu oublies ton mot de passe')}
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={stop} onBlur={() => email.trim() !== user.email && patch({ email: email.trim() })} />
          </label>
          <p className="small">{t('Facultatif. Elle ne sert qu\'à ça, et seulement si l\'admin a réglé l\'envoi d\'e-mails.')}</p>
        </Card>
        <Card title={t('Mot de passe')}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await api('/api/me/password', 'POST', { current, next })
                setCurrent('')
                setNext('')
                setMsg(t('Mot de passe changé. Tes autres appareils devront se reconnecter.'))
              } catch (err) {
                setMsg(errorText(err))
              }
            }}
          >
            <label className="field">{t('Actuel')}<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} onKeyDown={stop} /></label>
            <label className="field">{t('Nouveau (')}{MIN_PASSWORD} {t('caractères minimum)')}<input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} onKeyDown={stop} /></label>
            <button className="chip primary" disabled={!current || !next}>{t('Changer')}</button>
            {msg && <p className="small" role="status">{msg}</p>}
          </form>
        </Card>
        <Card title={t('Emporter mes textes')}>
          <p className="small">{t('Un fichier .lookout avec tous tes projets, ton univers, tes notes et tes idées. Pour changer de serveur, ou juste pour l\'avoir chez toi.')}</p>
          <div className="btnRow">
            <a className="chip primary" href="/api/me/export" download>{t('Exporter mon compte')}</a>
            <label className="chip">
              {t('Importer…')}
              <input
                type="file"
                accept=".lookout,.json,application/json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  try {
                    const r = await api<{ added: number }>('/api/me/import', 'POST', f)
                    setImportMsg(r.added > 0 ? t('{added} projet{s} ajouté{s}.', { added: r.added, s: r.added > 1 ? 's' : '' }) : t('Rien de nouveau : ces projets sont déjà là.'))
                    onImported()
                  } catch (err) {
                    setImportMsg(errorText(err))
                  }
                }}
              />
            </label>
          </div>
          <p className="small">{t('L\'import ajoute les projets du fichier à ton compte, sans rien effacer.')}</p>
          {importMsg && <p className="small" role="status">{importMsg}</p>}
        </Card>
      </div>
    </>
  )
}

// ---------- Comptes ----------

type AdminUser = User & { words: number }

function Users({ me, notify }: { me: User; notify: (m: string) => void }) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [version, setVersion] = useState('')
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [shown, setShown] = useState<{ login: string; password: string } | null>(null) // mot de passe provisoire à transmettre
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const r = await api<{ users: AdminUser[]; version: string }>('/api/admin/users')
      setUsers(r.users)
      setVersion(r.version)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  useEffect(() => void load(), [load])

  const act = async (fn: () => Promise<void>) => {
    setError('')
    try {
      await fn()
      await load()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <>
      <h2>{t('Comptes')}</h2>
      <p className="intro">{users.length} {t('compte')}{users.length > 1 ? 's' : ''} {t('sur cette installation · Lookout')} {version}</p>
      {error && <p className="formError" role="alert">{error}</p>}
      {shown && (
        <div className="notice" role="status">
          <b>{t('Mot de passe provisoire de {login} :', { login: shown.login })} <code>{shown.password}</code></b>
          <p className="small">{t('Transmets-le à la personne. Il ne sera plus affiché ; elle devra le changer à sa première connexion.')}</p>
          <button className="chip" onClick={() => setShown(null)}>{t('C\'est noté')}</button>
        </div>
      )}
      <div className="scrollX">
        <table className="acctTable">
          <thead>
            <tr><th>{t('Nom')}</th><th>{t('Identifiant')}</th><th>{t('Rôle')}</th><th>{t('Dernière visite')}</th><th>{t('Mots')}</th><th></th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}{u.id === me.id ? t(' (toi)') : ''}</td>
                <td>{u.login}</td>
                <td>
                  <select
                    value={u.role}
                    aria-label={t('Rôle de {name}', { name: u.name })}
                    onChange={(e) => act(async () => void (await api(`/api/admin/users/${u.id}`, 'PATCH', { role: e.target.value })))}
                  >
                    <option value="author">{t('Auteur')}</option>
                    <option value="admin">{t('Admin')}</option>
                  </select>
                </td>
                <td>{u.mustChange ? t('mot de passe provisoire') : fmtDate(u.lastSeen)}</td>
                <td className="num">{u.words.toLocaleString(locale())}</td>
                <td>
                  {u.id !== me.id && (
                    <div className="btnRow">
                      <button
                        className="chip"
                        onClick={() =>
                          act(async () => {
                            const r = await api<{ tempPassword: string }>(`/api/admin/users/${u.id}/reset`, 'POST', {})
                            setShown({ login: u.login, password: r.tempPassword })
                          })
                        }
                      >
                        {t('Réinitialiser le mot de passe')}
                      </button>
                      {confirmDelete === u.id ? (
                        <>
                          <button className="chip danger" onClick={() => act(async () => { await api(`/api/admin/users/${u.id}`, 'DELETE'); setConfirmDelete(null); notify(t('Compte {login} supprimé.', { login: u.login })) })}>{t('Supprimer ses textes aussi')}</button>
                          <button className="chip" onClick={() => setConfirmDelete(null)}>{t('Annuler')}</button>
                        </>
                      ) : (
                        <button className="chip" onClick={() => setConfirmDelete(u.id)}>{t('Supprimer')}</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="acctGrid">
        <Card title={t('Créer un compte')}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void act(async () => {
                const r = await api<{ user: User; tempPassword: string }>('/api/admin/users', 'POST', { name, login })
                setShown({ login: r.user.login, password: r.tempPassword })
                setName('')
                setLogin('')
              })
            }}
          >
            <label className="field">{t('Nom')}<input value={name} placeholder={t('Léa')} onChange={(e) => setName(e.target.value)} onKeyDown={stop} /></label>
            <label className="field">{t('Identifiant')}<input value={login} placeholder="lea" onChange={(e) => setLogin(e.target.value)} onKeyDown={stop} /></label>
            <p className="small">{t('Lookout génère un mot de passe provisoire, à changer à la première connexion.')}</p>
            <button className="chip primary" disabled={!login.trim()}>{t('Créer le compte')}</button>
          </form>
        </Card>
      </div>
    </>
  )
}

// ---------- Sauvegardes ----------

type Backup = { name: string; size: number; createdAt: string; users: number | null; beforeRestore: boolean }

function Backups({ notify }: { notify: (m: string) => void }) {
  const [list, setList] = useState<Backup[]>([])
  const [confirm, setConfirm] = useState<string | null>(null) // nom de la sauvegarde à restaurer, ou « upload »
  const [upload, setUpload] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setList((await api<{ backups: Backup[] }>('/api/admin/backups')).backups)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  useEffect(() => void load(), [load])

  // Après une restauration, toutes les données ont changé : on oublie la
  // copie locale et on recharge la page.
  const restore = async () => {
    setBusy(true)
    setError('')
    try {
      if (confirm === 'upload' && upload) await api('/api/admin/restore-upload', 'POST', upload)
      else await api(`/api/admin/backups/${encodeURIComponent(confirm!)}/restore`, 'POST', {})
      forgetCache()
      location.reload()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  const label = confirm === 'upload' ? upload?.name : list.find((b) => b.name === confirm) ? fmtDate(list.find((b) => b.name === confirm)!.createdAt) : ''

  return (
    <>
      <h2>{t('Sauvegardes')}</h2>
      <p className="intro">{t('Une sauvegarde complète chaque nuit à 3 h. Les 30 dernières sont gardées.')}</p>
      <div className="btnRow" style={{ marginBottom: 14 }}>
        <button className="chip primary" disabled={busy} onClick={async () => { try { await api('/api/admin/backups', 'POST', {}); notify(t('Sauvegarde faite.')); await load() } catch (e) { setError(errorText(e)) } }}>{t('Sauvegarder maintenant')}</button>
        <label className="chip">
          {t('Restaurer depuis un fichier…')}
          <input type="file" accept=".db" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setUpload(f); setConfirm('upload') } }} />
        </label>
      </div>
      {error && <p className="formError" role="alert">{error}</p>}
      {confirm && (
        <div className="notice warn" role="alertdialog" aria-label={t('Confirmer la restauration')}>
          <b>{t('Restaurer « {label} » ?', { label: label ?? '' })}</b>
          <p className="small">{t('Tous les comptes reviennent à cet état. Ce qui a été écrit depuis est perdu. Une sauvegarde de l\'état actuel est faite juste avant, au cas où.')}</p>
          <div className="btnRow">
            <button className="chip danger" disabled={busy} onClick={restore}>{t('Oui, restaurer')}</button>
            <button className="chip" onClick={() => { setConfirm(null); setUpload(null) }}>{t('Annuler')}</button>
          </div>
        </div>
      )}
      <div className="scrollX">
        <table className="acctTable">
          <thead><tr><th>{t('Date')}</th><th>{t('Comptes')}</th><th>{t('Taille')}</th><th></th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={4} className="small">{t('Pas encore de sauvegarde.')}</td></tr>}
            {list.map((b) => (
              <tr key={b.name}>
                <td>{fmtDate(b.createdAt)}{b.beforeRestore ? t(' · avant restauration') : ''}</td>
                <td className="num">{b.users ?? '?'}</td>
                <td className="num">{fmtSize(b.size)}</td>
                <td>
                  <div className="btnRow">
                    <a className="chip" href={`/api/admin/backups/${encodeURIComponent(b.name)}`} download>{t('Télécharger')}</a>
                    <button className="chip warn" onClick={() => setConfirm(b.name)}>{t('Restaurer')}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small">{t('Chaque sauvegarde est une copie de la base (fichier .db).')}</p>
      <Offsite notify={notify} />
    </>
  )
}

// ---------- Réglages de l'installation ----------

function InstallSettings({ notify }: { notify: (m: string) => void }) {
  const [s, setS] = useState<{ defaultLang: 'fr' | 'en'; openRegistration: boolean } | null>(null)
  useEffect(() => {
    api<{ defaultLang: 'fr' | 'en'; openRegistration: boolean }>('/api/admin/settings').then(setS, () => notify(t('Le serveur ne répond pas.')))
  }, [notify])
  const save = async (patch: Partial<NonNullable<typeof s>>) => {
    try {
      setS(await api('/api/admin/settings', 'PATCH', patch))
      notify(t('Enregistré.'))
    } catch (e) {
      notify(errorText(e))
    }
  }
  if (!s) return <p className="small">{t('Chargement…')}</p>
  return (
    <>
      <h2>{t('Réglages de l\'installation')}</h2>
      <p className="intro">{t('Ils valent pour tous les comptes de ce serveur.')}</p>
      <div className="acctGrid">
        <Card title={t('Langue par défaut')}>
          <div className="seg" role="radiogroup" aria-label={t('Langue par défaut')}>
            <button type="button" role="radio" aria-checked={s.defaultLang === 'fr'} onClick={() => save({ defaultLang: 'fr' })}>Français</button>
            <button type="button" role="radio" aria-checked={s.defaultLang === 'en'} onClick={() => save({ defaultLang: 'en' })}>English</button>
          </div>
          <p className="small">{t('Celle des nouveaux comptes et de l\'écran de connexion.')}</p>
        </Card>
        <Card title={t('Inscription libre')}>
          <label className="check">
            <input type="checkbox" checked={s.openRegistration} onChange={(e) => save({ openRegistration: e.target.checked })} /> {t('N\'importe qui peut créer un compte depuis l\'écran de connexion')}
          </label>
          <p className="small">{t('Coupée : seul l\'admin crée des comptes. À n\'ouvrir que si ton serveur est réservé à des gens de confiance.')}</p>
        </Card>
        <MailSettings notify={notify} />
      </div>
    </>
  )
}

// ---------- Envoi d'e-mails (mot de passe oublié) ----------

type Mail = { host: string; port: number; secure: boolean; user: string; from: string; publicUrl: string; passSet: boolean; enabled: boolean }

function MailSettings({ notify }: { notify: (m: string) => void }) {
  const [m, setM] = useState<Mail | null>(null)
  const [pass, setPass] = useState('')
  const [testMsg, setTestMsg] = useState('')
  useEffect(() => {
    api<Mail>('/api/admin/mail').then(setM, () => {})
  }, [])
  if (!m) return null
  const field = (key: 'host' | 'user' | 'from' | 'publicUrl', label: string, placeholder: string, type = 'text') => (
    <label className="field">
      {label}
      <input type={type} value={m[key]} placeholder={placeholder} onChange={(e) => setM({ ...m, [key]: e.target.value })} onKeyDown={stop} />
    </label>
  )
  const save = async () => {
    try {
      setM(await api<Mail>('/api/admin/mail', 'PATCH', { ...m, pass }))
      setPass('')
      notify(t('Enregistré.'))
    } catch (e) {
      notify(errorText(e))
    }
  }
  return (
    <section className="acctCard wideCard">
      <h3>{t('Envoi d\'e-mails')} {m.enabled ? <span className="badge ok">{t('actif')}</span> : <span className="badge">{t('pas réglé')}</span>}</h3>
      <p className="small">{t('Sert au lien « Mot de passe oublié ? ». Utilise le serveur d\'envoi (SMTP) de ta boîte mail : par exemple smtp.gmail.com, port 587, avec un « mot de passe d\'application ».')}</p>
      <div className="formGrid">
        {field('host', t('Serveur SMTP'), 'smtp.gmail.com')}
        <label className="field">
          {t('Port')}
          <input type="number" value={m.port} onChange={(e) => setM({ ...m, port: Number(e.target.value) })} onKeyDown={stop} />
        </label>
        {field('user', t('Identifiant SMTP'), 'toi@gmail.com')}
        <label className="field">
          {t('Mot de passe SMTP')}
          <input type="password" autoComplete="new-password" value={pass} placeholder={m.passSet ? t('(inchangé)') : ''} onChange={(e) => setPass(e.target.value)} onKeyDown={stop} />
        </label>
        {field('from', t('Expéditeur'), 'Lookout <toi@gmail.com>')}
        {field('publicUrl', t('Adresse de Lookout (pour le lien)'), 'https://lookout.mondomaine.fr', 'url')}
      </div>
      <label className="check">
        <input type="checkbox" checked={m.secure} onChange={(e) => setM({ ...m, secure: e.target.checked })} /> {t('Connexion chiffrée dès le départ (port 465)')}
      </label>
      <div className="btnRow">
        <button className="chip primary" onClick={() => void save()}>{t('Enregistrer')}</button>
        <button
          className="chip"
          disabled={!m.enabled}
          onClick={async () => {
            setTestMsg(t('Envoi…'))
            try {
              const r = await api<{ to: string }>('/api/admin/mail/test', 'POST', {})
              setTestMsg(t('E-mail de test envoyé à {to}.', { to: r.to }))
            } catch (e) {
              setTestMsg(errorText(e))
            }
          }}
        >
          {t('M\'envoyer un e-mail de test')}
        </button>
      </div>
      {testMsg && <p className="small" role="status">{testMsg}</p>}
    </section>
  )
}

// ---------- Copie des sauvegardes ailleurs (WebDAV) ----------

type OffsiteState = { enabled: boolean; url: string; user: string; passSet: boolean; last: { at: string; ok: boolean; file: string; error: string } | null }

function Offsite({ notify }: { notify: (m: string) => void }) {
  const [o, setO] = useState<OffsiteState | null>(null)
  const [pass, setPass] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    api<OffsiteState>('/api/admin/offsite').then(setO, () => {})
  }, [])
  if (!o) return null
  const save = async (patch: Partial<OffsiteState> & { pass?: string }) => {
    try {
      setO(await api<OffsiteState>('/api/admin/offsite', 'PATCH', patch))
      setPass('')
      notify(t('Enregistré.'))
    } catch (e) {
      notify(errorText(e))
    }
  }
  const run = async (path: string, ok: string) => {
    setMsg(t('Envoi…'))
    try {
      const r = await api<{ ok: boolean; error?: string }>(path, 'POST', {})
      setMsg(r.ok ? ok : t('Échec : {error}', { error: r.error ?? '' }))
      setO(await api<OffsiteState>('/api/admin/offsite'))
    } catch (e) {
      setMsg(errorText(e))
    }
  }
  return (
    <section className="acctCard" style={{ marginTop: 18 }}>
      <h3>
        {t('Copie ailleurs (WebDAV)')} {o.enabled && o.url ? <span className="badge ok">{t('actif')}</span> : <span className="badge">{t('coupé')}</span>}
      </h3>
      <p className="small">{t('Après chaque sauvegarde, Lookout en envoie une copie sur un autre stockage : Nextcloud, kDrive, NAS Synology… Si le Pi ou son disque lâche, tes textes restent à l\'abri.')}</p>
      <div className="formGrid">
        <label className="field">
          {t('Adresse WebDAV du dossier')}
          <input type="url" value={o.url} placeholder="https://cloud.exemple.fr/remote.php/dav/files/toi/Lookout" onChange={(e) => setO({ ...o, url: e.target.value })} onKeyDown={stop} />
        </label>
        <label className="field">
          {t('Identifiant')}
          <input value={o.user} onChange={(e) => setO({ ...o, user: e.target.value })} onKeyDown={stop} />
        </label>
        <label className="field">
          {t('Mot de passe (d\'application, de préférence)')}
          <input type="password" autoComplete="new-password" value={pass} placeholder={o.passSet ? t('(inchangé)') : ''} onChange={(e) => setPass(e.target.value)} onKeyDown={stop} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={o.enabled} onChange={(e) => setO({ ...o, enabled: e.target.checked })} /> {t('Envoyer chaque sauvegarde sur ce stockage')}
      </label>
      <div className="btnRow">
        <button className="chip primary" onClick={() => void save({ enabled: o.enabled, url: o.url, user: o.user, pass })}>{t('Enregistrer')}</button>
        <button className="chip" disabled={!o.url} onClick={() => void run('/api/admin/offsite/test', t('Essai réussi : un fichier lookout-test.txt est dans le dossier.'))}>{t('Tester')}</button>
        <button className="chip" disabled={!o.enabled || !o.url} onClick={() => void run('/api/admin/offsite/send', t('Dernière sauvegarde envoyée.'))}>{t('Envoyer la dernière sauvegarde')}</button>
      </div>
      {msg && <p className="small" role="status">{msg}</p>}
      {o.last && (
        <p className={`small ${o.last.ok ? 'ok' : 'err'}`}>
          {o.last.ok
            ? t('Dernier envoi : {file}, {date}.', { file: o.last.file, date: fmtDate(o.last.at) })
            : t('Dernier envoi raté ({date}) : {error}', { date: fmtDate(o.last.at), error: o.last.error })}
        </p>
      )}
      <p className="small">{t('Pas de WebDAV ? Tu peux aussi brancher un disque USB ou un dossier de NAS sur /data/backups : voir le guide.')}{' '}
        <a href={`https://github.com/TheCraftLab/lookout/blob/main/docs/backups${getLang() === 'en' ? '' : '.fr'}.md`} target="_blank" rel="noreferrer">{t('Guide des sauvegardes')}</a>
      </p>
    </section>
  )
}
