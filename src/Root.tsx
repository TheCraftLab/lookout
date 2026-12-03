// Le point d'entrée de Lookout. Avant d'ouvrir l'éditeur, on vérifie :
// 1. Le serveur répond-il ? Faut-il créer le compte admin (premier lancement) ?
// 2. Quelqu'un est-il connecté ? Sinon : écran de connexion.
// 3. Mot de passe provisoire ? On demande d'en choisir un.
// 4. On charge les textes du compte, puis on ouvre l'éditeur.

import { useCallback, useEffect, useState } from 'react'
import App from './App'
import { ApiError, api, type Health, type User } from './lib/api'
import { setChannel } from './lib/flags'
import { merge, pull } from './lib/sync'
import { loadCachedLibrary, loadSyncMeta, newLibrary, prepareLibrary, quickHash, setStorageUser } from './lib/storage'
import { ChangePasswordScreen, ForgotScreen, LoginScreen, ResetPasswordScreen, ServerDownScreen, SetupScreen } from './components/AuthScreens'
import type { Library } from './types'
import { setVersionsUser } from './lib/versions'
import { setLang, t } from './lib/i18n'

export type Boot = { library: Library; revision: number; serverJson: string }

type State =
  | { kind: 'loading' }
  | { kind: 'down' }
  | { kind: 'setup'; health: Health }
  | { kind: 'login'; health: Health }
  | { kind: 'forgot'; health: Health }
  | { kind: 'reset'; token: string }
  | { kind: 'password'; user: User }
  | { kind: 'ready'; user: User; boot: Boot }

// Choisit les textes de départ : ceux du serveur, ou la copie locale
// si elle a des modifications pas encore envoyées (écrites hors ligne).
async function loadBoot(user: User): Promise<Boot> {
  setStorageUser(user.id)
  setVersionsUser(user.id)
  const server = await pull()
  const local = loadCachedLibrary()
  const meta = loadSyncMeta()
  const serverJson = server.library ? JSON.stringify(server.library) : ''
  let library: Library
  if (!server.library) library = local ?? newLibrary() // compte neuf
  else if (!local) library = prepareLibrary(server.library)
  else {
    const dirty = !meta || quickHash(JSON.stringify(local)) !== meta.hash
    if (!dirty) library = prepareLibrary(server.library)
    else if (meta && meta.revision === server.revision) library = local // personne d'autre n'a écrit
    else library = merge(local, server.library)
  }
  return { library, revision: server.revision, serverJson }
}

export default function Root() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  const start = useCallback(async () => {
    try {
      const health = await api<Health>('/api/health')
      setLang(health.defaultLang) // la langue des écrans de connexion
      setChannel(health.channel) // prod, bêta ou aperçu : décide des fonctions en test
      if (health.needsSetup) return setState({ kind: 'setup', health })
      // Arrivée par le lien « nouveau mot de passe » reçu par e-mail
      const token = new URLSearchParams(location.search).get('reset')
      if (token) return setState({ kind: 'reset', token })
      try {
        const { user } = await api<{ user: User }>('/api/me')
        await enter(user)
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) setState({ kind: 'login', health })
        else throw e
      }
    } catch {
      setState({ kind: 'down' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const enter = async (user: User) => {
    setLang(user.lang)
    if (user.mustChange) return setState({ kind: 'password', user })
    setState({ kind: 'ready', user, boot: await loadBoot(user) })
  }

  useEffect(() => {
    void start()
  }, [start])

  switch (state.kind) {
    case 'loading':
      return <div className="authPage"><p className="small">{t('Chargement…')}</p></div>
    case 'down':
      return <ServerDownScreen onRetry={() => void start()} />
    case 'setup':
      return <SetupScreen health={state.health} onDone={(u) => void enter(u)} />
    case 'login':
      return <LoginScreen health={state.health} onDone={(u) => void enter(u)} onForgot={() => setState({ kind: 'forgot', health: state.health })} />
    case 'forgot':
      return <ForgotScreen health={state.health} onBack={() => setState({ kind: 'login', health: state.health })} />
    case 'reset':
      return (
        <ResetPasswordScreen
          token={state.token}
          onDone={() => {
            history.replaceState(null, '', location.pathname) // on retire le jeton de l'adresse
            void start()
          }}
        />
      )
    case 'password':
      return <ChangePasswordScreen user={state.user} onDone={() => void enter({ ...state.user, mustChange: false })} />
    case 'ready':
      return (
        <App
          key={state.user.id}
          user={state.user}
          boot={state.boot}
          onUserChange={(user) => setState({ ...state, user })}
          onLoggedOut={() => void start()}
        />
      )
  }
}
