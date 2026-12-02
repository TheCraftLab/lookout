// Tests de bout en bout : un vrai navigateur utilise Lookout comme toi.
// Lance-les avec : npm run build && (cd server && npm run build) && npm run test:e2e
import { defineConfig } from '@playwright/test'

const PORT = 8099

export default defineConfig({
  testDir: 'e2e',
  workers: 1, // les tests se suivent : le premier crée le compte admin
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1400, height: 850 } },
  webServer: {
    // Un serveur neuf, avec un dossier de données vide à chaque lancement.
    command: `rm -rf e2e/.data && PORT=${PORT} DATA_DIR=e2e/.data STATIC_DIR=dist node --disable-warning=ExperimentalWarning server/dist/index.js`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
  },
})
