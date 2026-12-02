import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Pendant le développement (npm run dev), les appels /api partent vers
// le serveur lancé à côté (cd server && npm run dev).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:8090' } },
})
