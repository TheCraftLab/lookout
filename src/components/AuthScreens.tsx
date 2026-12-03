// Les écrans avant l'éditeur : premier lancement, connexion,
// nouveau mot de passe, serveur injoignable.

import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, api, type Health, type User } from '../lib/api'
import { setLang as setUiLang, t } from '../lib/i18n'

export const MIN_PASSWORD = 10

// Le message à afficher pour chaque erreur du serveur.
export function errorText(e: unknown): string {
  if (!(e instanceof ApiError)) return t('Le serveur ne répond pas. Réessaie dans un instant.')
  const m: Record<string, string> = {
    bad_credentials: t('Identifiant ou mot de passe incorrect.'),
    too_many_tries: t('Trop d\'essais ratés. Réessaie dans {n} minutes.', { n: String(e.data.retryInMinutes ?? 15) }),
    bad_login: t('L\'identifiant doit faire 2 à 32 caractères : lettres sans accent, chiffres, point, tiret.'),
    short_password: t('Le mot de passe doit faire au moins {MIN_PASSWORD} caractères.', { MIN_PASSWORD }),
    login_taken: t('Cet identifiant est déjà pris.'),
    registration_closed: t('L\'inscription est fermée sur cette installation.'),
    last_admin: t('Il faut garder au moins un administrateur.'),
    cannot_delete_self: t('Tu ne peux pas supprimer ton propre compte.'),
    bad_file: t('Ce fichier n\'est pas reconnu.'),
    mismatch: t('Les deux mots de passe ne sont pas identiques.'),
    bad_token: t('Ce lien n\'est plus valable. Demande un nouveau lien.'),
    bad_email: t('Cette adresse e-mail n\'est pas valable.'),
    bad_url: t('Cette adresse doit commencer par http:// ou https://.'),
    no_backup: t('Aucune sauvegarde à envoyer pour l\'instant.'),
    offsite_failed: t('L\'envoi a échoué : {detail}', { detail: String(e.data.detail ?? '') }),
    mail_off: t('L\'envoi d\'e-mails n\'est pas réglé sur cette installation.'),
    no_email: t('Ajoute d\'abord ton adresse e-mail dans Mon compte.'),
    read_only: t('Ce projet t\'est partagé en lecture seule.'),
    not_found: t('Ce projet n\'est plus partagé avec toi.'),
    bad_target: t('Choisis un autre compte que le tien.'),
    locked: t('{name} écrit dans ce chapitre en ce moment.', { name: String(e.data.holder ?? '?') }),
    send_failed: t('L\'e-mail n\'est pas parti : {detail}', { detail: String(e.data.detail ?? '') }),
  }
  return m[e.code] ?? t('Erreur du serveur ({code}).', { code: e.code })
}

// Le logo : un phare.
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="logo">
      <rect width="48" height="48" rx="11" fill="var(--blue)" />
      <path d="M16 40 21 18h6l5 22" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M18.6 29h10.8M17.4 34.5h13.2" stroke="#fff" strokeWidth="2" />
      <rect x="18" y="11" width="12" height="7" rx="1.5" fill="#fff" />
      <path d="M15 11 24 6l9 5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
      <circle cx="24" cy="14.5" r="1.8" fill="#d9480f" />
    </svg>
  )
}

function AuthBox({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="authPage">
      <div className="authBox">
        <Logo />
        <h1>{title}</h1>
        <p className="intro">{intro}</p>
        {children}
      </div>
    </div>
  )
}

// Un champ de formulaire avec son libellé.
function Field(props: { label: string; value: string; onChange: (v: string) => void; type?: string; autoFocus?: boolean; autoComplete?: string; id: string }) {
  return (
    <label className="field" htmlFor={props.id}>
      {props.label}
      <input
        id={props.id}
        type={props.type ?? 'text'}
        value={props.value}
        autoFocus={props.autoFocus}
        autoComplete={props.autoComplete}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  )
}

// Petit outil : gère « en cours » et le message d'erreur d'un formulaire.
function useSubmit(action: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }
  return { busy, error, setError, onSubmit }
}

// ---------- Premier lancement ----------

export function SetupScreen({ health, onDone }: { health: Health; onDone: (u: User) => void }) {
  const [lang, setLang] = useState<'fr' | 'en'>(health.defaultLang)
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, onSubmit } = useSubmit(async () => {
    const r = await api<{ user: User }>('/api/setup', 'POST', { name, login, password, lang })
    onDone(r.user)
  })
  return (
    <AuthBox title={t('Bienvenue sur Lookout')} intro={t('Crée le compte administrateur. C\'est lui qui créera les comptes des autres.')}>
      <form onSubmit={onSubmit}>
        <div className="seg" role="radiogroup" aria-label={t('Langue')}>
          <button type="button" role="radio" aria-checked={lang === 'fr'} onClick={() => { setUiLang('fr'); setLang('fr') }}>Français</button>
          <button type="button" role="radio" aria-checked={lang === 'en'} onClick={() => { setUiLang('en'); setLang('en') }}>English</button>
        </div>
        <Field id="s-name" label={t('Ton nom')} value={name} onChange={setName} autoFocus />
        <Field id="s-login" label={t('Identifiant')} value={login} onChange={setLogin} autoComplete="username" />
        <Field id="s-pass" label={t('Mot de passe ({MIN_PASSWORD} caractères minimum)', { MIN_PASSWORD })} type="password" value={password} onChange={setPassword} autoComplete="new-password" />
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="bigBtn" disabled={busy}>{t('Créer le compte et commencer')}</button>
        <p className="small">{t('Cet écran n\'apparaît qu\'une fois, tant qu\'aucun compte n\'existe.')}</p>
      </form>
    </AuthBox>
  )
}

// ---------- Connexion (et inscription, si l'admin l'a ouverte) ----------

export function LoginScreen({ health, onDone, onForgot }: { health: Health; onDone: (u: User) => void; onForgot: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const { busy, error, setError, onSubmit } = useSubmit(async () => {
    const r =
      mode === 'login'
        ? await api<{ user: User }>('/api/login', 'POST', { login, password, remember })
        : await api<{ user: User }>('/api/register', 'POST', { name, login, password })
    onDone(r.user)
  })
  const register = mode === 'register'
  return (
    <AuthBox title={t('Lookout')} intro={register ? t('Crée ton compte pour commencer à écrire.') : t('Connecte-toi pour retrouver tes textes.')}>
      <form onSubmit={onSubmit}>
        {register && <Field id="l-name" label={t('Ton nom')} value={name} onChange={setName} autoFocus />}
        <Field id="l-login" label={t('Identifiant')} value={login} onChange={setLogin} autoFocus={!register} autoComplete="username" />
        <Field
          id="l-pass"
          label={register ? t('Mot de passe ({MIN_PASSWORD} caractères minimum)', { MIN_PASSWORD }) : t('Mot de passe')}
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete={register ? 'new-password' : 'current-password'}
        />
        {!register && (
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t('Rester connecté sur cet appareil (30 jours)')}
          </label>
        )}
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="bigBtn" disabled={busy}>{register ? t('Créer mon compte') : t('Se connecter')}</button>
        {!register && (
          <p className="small">
            <button type="button" className="link" onClick={onForgot}>{t('Mot de passe oublié ?')}</button>
          </p>
        )}
        {health.openRegistration && (
          <p className="small">
            <button type="button" className="link" onClick={() => { setMode(register ? 'login' : 'register'); setError('') }}>
              {register ? t('J\'ai déjà un compte') : t('Pas encore de compte ? En créer un')}
            </button>
          </p>
        )}
        {health.demo && (
          <p className="small">
            <button type="button" className="link" onClick={() => void api('/api/demo/resume', 'POST').then(() => location.reload())}>
              {t('Revenir au compte de la démo')}
            </button>
          </p>
        )}
      </form>
    </AuthBox>
  )
}

// ---------- Mot de passe oublié ----------

export function ForgotScreen({ health, onBack }: { health: Health; onBack: () => void }) {
  const [who, setWho] = useState('')
  const [sent, setSent] = useState(false)
  const { busy, error, onSubmit } = useSubmit(async () => {
    await api('/api/forgot', 'POST', { login: who })
    setSent(true)
  })
  const back = <p className="small"><button type="button" className="link" onClick={onBack}>{t('← Retour à la connexion')}</button></p>
  // Pas d'envoi d'e-mails réglé : on explique les deux autres moyens.
  if (!health.mailEnabled)
    return (
      <AuthBox title={t('Mot de passe oublié')} intro={t('Demande à l\'admin de ton installation de réinitialiser ton mot de passe (Administration > Comptes). Il te donnera un mot de passe provisoire.')}>
        <p className="small">{t('Tu es l\'admin ? Sur la machine qui fait tourner Lookout, lance :')}</p>
        <pre className="cmd">docker exec lookout lookout-reset {t('ton-identifiant')}</pre>
        {back}
      </AuthBox>
    )
  return (
    <AuthBox title={t('Mot de passe oublié')} intro={sent ? t('Si un compte correspond et a une adresse e-mail, un lien vient de partir. Il est valable une heure. Pense à regarder dans les indésirables.') : t('Indique ton identifiant ou ton adresse e-mail : tu recevras un lien pour choisir un nouveau mot de passe.')}>
      {!sent && (
        <form onSubmit={onSubmit}>
          <Field id="f-who" label={t('Identifiant ou adresse e-mail')} value={who} onChange={setWho} autoFocus autoComplete="username" />
          {error && <p className="formError" role="alert">{error}</p>}
          <button className="bigBtn" disabled={busy || !who.trim()}>{t('Recevoir un lien')}</button>
        </form>
      )}
      {back}
    </AuthBox>
  )
}

// Écran ouvert par le lien reçu par e-mail.
export function ResetPasswordScreen({ token, onDone }: { token: string; onDone: () => void }) {
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [done, setDone] = useState(false)
  const { busy, error, onSubmit } = useSubmit(async () => {
    if (next !== again) throw new ApiError(400, 'mismatch', {})
    await api('/api/reset-password', 'POST', { token, password: next })
    setDone(true)
  })
  if (done)
    return (
      <AuthBox title={t('Mot de passe changé')} intro={t('Tu peux te connecter avec ton nouveau mot de passe.')}>
        <button className="bigBtn" onClick={onDone}>{t('Se connecter')}</button>
      </AuthBox>
    )
  return (
    <AuthBox title={t('Nouveau mot de passe')} intro={t('Choisis ton nouveau mot de passe.')}>
      <form onSubmit={onSubmit}>
        <Field id="r-new" label={t('Nouveau mot de passe ({MIN_PASSWORD} caractères minimum)', { MIN_PASSWORD })} type="password" value={next} onChange={setNext} autoFocus autoComplete="new-password" />
        <Field id="r-again" label={t('Encore une fois')} type="password" value={again} onChange={setAgain} autoComplete="new-password" />
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="bigBtn" disabled={busy}>{t('Enregistrer')}</button>
      </form>
      <p className="small"><button type="button" className="link" onClick={onDone}>{t('← Retour à la connexion')}</button></p>
    </AuthBox>
  )
}

// ---------- Mot de passe provisoire à changer ----------

export function ChangePasswordScreen({ user, onDone }: { user: User; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const { busy, error, onSubmit } = useSubmit(async () => {
    if (next !== again) throw new ApiError(400, 'mismatch', {})
    await api('/api/me/password', 'POST', { current, next })
    onDone()
  })
  return (
    <AuthBox title={t('Bonjour {name}', { name: user.name })} intro={t('Ton mot de passe est provisoire. Choisis le tien pour continuer.')}>
      <form onSubmit={onSubmit}>
        <Field id="p-cur" label={t('Mot de passe provisoire')} type="password" value={current} onChange={setCurrent} autoFocus autoComplete="current-password" />
        <Field id="p-new" label={t('Nouveau mot de passe ({MIN_PASSWORD} caractères minimum)', { MIN_PASSWORD })} type="password" value={next} onChange={setNext} autoComplete="new-password" />
        <Field id="p-again" label={t('Encore une fois')} type="password" value={again} onChange={setAgain} autoComplete="new-password" />
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="bigBtn" disabled={busy}>{t('Enregistrer et commencer')}</button>
      </form>
    </AuthBox>
  )
}

// ---------- Serveur injoignable ----------

export function ServerDownScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <AuthBox title={t('Serveur injoignable')} intro={t('Lookout n\'arrive pas à joindre son serveur. Vérifie qu\'il est allumé et que tu es sur le bon réseau.')}>
      <button className="bigBtn" onClick={onRetry}>{t('Réessayer')}</button>
    </AuthBox>
  )
}
