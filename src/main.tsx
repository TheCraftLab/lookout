import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Les polices sont livrées avec l'appli : aucune requête vers Google.
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import './index.css'
import Root from './Root.tsx'
import { applyTheme } from './lib/theme'

// Avant la connexion, on suit le thème de l'ordinateur.
applyTheme('systeme')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
