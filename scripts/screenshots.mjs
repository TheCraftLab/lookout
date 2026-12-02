// Refait les captures d'écran du README (docs/images/).
// Lance d'abord : npm run build && (cd server && npm run build)
// Puis : npm run screenshots
//
// Le script démarre un serveur Lookout vide, crée un compte, y met un court
// texte d'exemple, puis photographie l'appli en français et en anglais.

import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium, devices } from '@playwright/test'

const PORT = 8097
const BASE = `http://localhost:${PORT}`
const OUT = path.resolve('docs/images')

const SAMPLE = {
  fr: {
    project: 'La nuit des signaux',
    universe: 'Port-Vigie',
    chapters: [
      ['Le quai', `Mara attendait au bout du quai depuis une heure. Le vent poussait la pluie de travers et les bateaux de Port-Vigie tiraient sur leurs amarres comme des chiens impatients.

— Tu es sûre qu'il viendra ? demanda Jonas en remontant son col.

Elle ne répondit pas. Sur la mer, une lumière venait d'apparaître, puis de s'éteindre. Trois fois. C'était le signal.

Jonas recula d'un pas. Il avait entendu les anciens parler de ces lumières, les soirs où l'on boit trop à la Taverne du Cormoran. Personne n'y croyait vraiment.

Mara, elle, y croyait depuis toujours.`],
      ['La taverne', ''],
      ['Le large', ''],
    ],
    entries: [
      ['personnage', 'Mara', { role: 'Héroïne, fille du capitaine disparu', caractere: 'Têtue, patiente, ne lâche jamais une piste.' }],
      ['personnage', 'Jonas', { role: 'Ami d\'enfance de Mara', caractere: 'Prudent, drôle quand il a peur.' }],
      ['lieu', 'Port-Vigie', { description: 'Petit port de pêche battu par les vents, au bout de la côte.' }],
      ['lieu', 'Taverne du Cormoran', { description: 'Là où les anciens racontent leurs histoires.' }],
    ],
  },
  en: {
    project: 'The Night of Signals',
    universe: 'Watchport',
    chapters: [
      ['The quay', `Mara had been waiting at the end of the quay for an hour. The wind drove the rain sideways and the boats of Watchport tugged at their moorings like restless dogs.

"Are you sure he'll come?" Jonas asked, turning up his collar.

She didn't answer. Out at sea, a light had just appeared, then gone out. Three times. That was the signal.

Jonas took a step back. He had heard the old-timers talk about those lights, on nights when people drank too much at the Cormorant Inn. Nobody really believed them.

Mara always had.`],
      ['The inn', ''],
      ['Open sea', ''],
    ],
    entries: [
      ['personnage', 'Mara', { role: 'Heroine, daughter of the missing captain', caractere: 'Stubborn, patient, never drops a lead.' }],
      ['personnage', 'Jonas', { role: 'Mara\'s childhood friend', caractere: 'Careful, funny when he is scared.' }],
      ['lieu', 'Watchport', { description: 'A small windswept fishing port at the end of the coast.' }],
      ['lieu', 'Cormorant Inn', { description: 'Where the old-timers tell their stories.' }],
    ],
  },
}

async function startServer() {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'lookout-shots-'))
  const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/dist/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, STATIC_DIR: 'dist' },
    stdio: 'ignore',
  })
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE + '/api/health')).ok) return { server, dataDir }
    } catch {
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Le serveur ne démarre pas')
}

async function shoot(browser, lang) {
  const s = SAMPLE[lang]
  const { server, dataDir } = await startServer()
  try {
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 860 }, colorScheme: 'light' })
    const page = await context.newPage()
    const headers = { Origin: BASE }
    await page.request.post('/api/setup', { headers, data: { name: 'Camille', login: 'camille', password: 'motdepasse123', lang } })
    await page.request.patch('/api/me', { headers, data: { tourDone: true } })

    // L'appli crée la bibliothèque de départ ; on la remplit avec l'exemple.
    await page.goto('/')
    let current
    for (let i = 0; i < 50 && !current?.library; i++) {
      await page.waitForTimeout(200)
      current = await (await page.request.get('/api/library')).json()
    }
    const lib = current.library
    const now = Date.now()
    const project = lib.projects[0]
    project.name = s.project
    project.chapters = s.chapters.map(([title, content], i) => ({
      id: `c${i + 1}`, title, content, updatedAt: now, summary: '', status: i === 0 ? 'relire' : 'brouillon', notes: [],
    }))
    lib.currentChapterId = 'c1'
    const universe = lib.universes.find((u) => u.id === project.universeId)
    universe.name = s.universe
    universe.entries = s.entries.map(([type, name, fields], i) => ({
      id: `e${i + 1}`, type, name, aliases: [], fields, relations: [], image: '', date: '', updatedAt: now,
    }))
    universe.updatedAt = now
    await page.request.put('/api/library', { headers, data: { baseRevision: current.revision, library: lib } })
    await page.goto('/')
    await page.locator('textarea').waitFor()
    await page.waitForTimeout(800)

    const file = (name) => path.join(OUT, `${name}-${lang}.png`)
    await page.screenshot({ path: file('editor') })

    await page.locator('.side h3[data-tour="univers"] + ul button').first().click()
    await page.locator('.side h3[data-tour="univers"] + ul button').first().waitFor()
    await page.getByRole('button', { name: /^M\s*Mara/ }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: file('universe') })

    await page.emulateMedia({ colorScheme: 'dark' })
    await page.locator('.side .chapters button.chap').first().click()
    await page.locator('.saved:not(.pending)').waitFor()
    await page.waitForTimeout(2500)
    await page.screenshot({ path: file('dark') })

    const phone = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, baseURL: BASE, storageState: await context.storageState(), colorScheme: 'light' })
    const mobile = await phone.newPage()
    await mobile.goto('/')
    await mobile.locator('textarea').waitFor()
    await mobile.locator('.burger').click() // le tiroir des chapitres
    await mobile.waitForTimeout(800)
    await mobile.screenshot({ path: file('phone') })
    await phone.close()
    await context.close()
    console.log(`Captures ${lang} : OK`)
  } finally {
    server.kill()
    rmSync(dataDir, { recursive: true, force: true })
  }
}

const browser = await chromium.launch()
try {
  for (const lang of ['fr', 'en']) await shoot(browser, lang)
} finally {
  await browser.close()
}
