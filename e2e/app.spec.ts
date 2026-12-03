// Le parcours principal de Lookout, dans un vrai navigateur.
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.describe.configure({ mode: 'serial' })

// Fait revenir les outils (ils se cachent pendant qu'on écrit).
const showTools = async (page: Page) => {
  await page.mouse.move(10, 10)
  await page.mouse.move(400, 300)
}
// Ouvre le menu « ⋯ » de la barre du haut (outils plus rares).
const openMore = async (page: Page) => {
  await showTools(page)
  await page.click('button[aria-label="Plus d\'outils"]')
}

test('premier lancement : création du compte admin', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Bienvenue sur Lookout' })).toBeVisible()
  await page.fill('#s-name', 'Camille')
  await page.fill('#s-login', 'camille')
  await page.fill('#s-pass', 'court')
  await page.click('.bigBtn')
  await expect(page.locator('.formError')).toContainText('au moins 10 caractères')
  await page.fill('#s-pass', 'motdepasse123')
  await page.click('.bigBtn')
  await expect(page.locator('textarea')).toBeVisible()
  // Le tutoriel s'ouvre la première fois
  await expect(page.locator('.tourCard')).toContainText('Bienvenue dans Lookout')
  await page.click('.tourCard >> text=Suivant')
  await expect(page.locator('.tourCard')).toContainText('Le focus')
  await expect(page.locator('.tourHole')).toBeVisible()
  await page.click('.tourCard >> text=Passer')
  await expect(page.locator('.tour')).toHaveCount(0)
  // … et pas la fois suivante
  await expect.poll(async () => (await (await page.request.get('/api/me')).json()).user.tourDone).toBe(true)
})

test('écrire : le texte part sur le serveur et revient sur un autre appareil', async ({ page, browser }) => {
  await page.goto('/')
  await page.fill('#l-login', 'camille')
  await page.fill('#l-pass', 'motdepasse123')
  await page.click('.bigBtn')
  const text = page.locator('textarea')
  await text.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Elias monta au phare.')
  // On attend que le serveur ait bien reçu la phrase (envoi 1,5 s après la frappe).
  await expect
    .poll(async () => JSON.stringify(await (await page.request.get('/api/library')).json()), { timeout: 10_000 })
    .toContain('Elias monta au phare.')
  await expect(page.locator('.saved')).toContainText('Enregistré sur le serveur')

  // Un « second appareil » : un navigateur tout neuf.
  const other = await (await browser.newContext()).newPage()
  await other.goto('/')
  await other.fill('#l-login', 'camille')
  await other.fill('#l-pass', 'motdepasse123')
  await other.click('.bigBtn')
  await expect(other.locator('textarea')).toHaveValue(/Elias monta au phare\./)
})

test("l'admin crée un compte, qui ne voit pas les textes des autres", async ({ page, browser }) => {
  await page.goto('/')
  await page.fill('#l-login', 'camille')
  await page.fill('#l-pass', 'motdepasse123')
  await page.click('.bigBtn')
  await showTools(page)
  await page.click('.me')
  await page.click('.menu >> text=Administration')
  await page.click('.acctNav >> text=Comptes')
  await page.fill('.acctCard input >> nth=0', 'Léa')
  await page.fill('.acctCard input >> nth=1', 'lea')
  await page.click('text=Créer le compte')
  const temp = await page.locator('.notice code').innerText()

  const lea = await (await browser.newContext()).newPage()
  await lea.goto('/')
  await lea.fill('#l-login', 'lea')
  await lea.fill('#l-pass', temp)
  await lea.click('.bigBtn')
  await expect(lea.getByRole('heading', { name: 'Bonjour Léa' })).toBeVisible()
  await lea.fill('#p-cur', temp)
  await lea.fill('#p-new', 'motdepassedelea')
  await lea.fill('#p-again', 'motdepassedelea')
  await lea.click('.bigBtn')
  await expect(lea.locator('textarea')).toBeVisible()
  await expect(lea.locator('textarea')).not.toHaveValue(/Elias/)
})

const login = async (page: Page, login = 'camille', pass = 'motdepasse123') => {
  await page.goto('/')
  await page.fill('#l-login', login)
  await page.fill('#l-pass', pass)
  await page.click('.bigBtn')
  await expect(page.locator('textarea')).toBeVisible()
}

// Le JSON de la bibliothèque enregistrée sur le serveur.
const serverLibrary = async (page: Page) => JSON.stringify(await (await page.request.get('/api/library')).json())

test('@ : créer une fiche qui n\'existe pas encore', async ({ page }) => {
  await login(page)
  const text = page.locator('textarea')
  await text.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Puis @Mira')
  await expect(page.locator('.mentions')).toContainText('+ Créer : Personnage')
  await page.keyboard.press('Enter')
  await expect(text).toHaveValue(/Puis Mira$/)
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('"name":"Mira"')
  // Mira est maintenant une fiche : retaper @Mi la propose
  await page.keyboard.type(' et @Mi')
  await expect(page.locator('.mentions button >> nth=0')).toContainText('Mira')
  await page.keyboard.press('Escape')
})

test('renommer une fiche la renomme dans tout le texte', async ({ page }) => {
  await login(page)
  await showTools(page)
  await page.click('.side >> text=Personnages')
  await page.click('.card >> text=Mira')
  const name = page.locator('.bigName')
  await name.fill('Mirabelle')
  await name.press('Enter')
  await expect(page.locator('.renameBox')).toContainText('« Mira » apparaît 1 fois dans 1 chapitre')
  await page.click('text=Remplacer partout')
  await expect(page.locator('.small.ok')).toContainText('1 remplacement')
  await page.click('.tools >> text=Écrire')
  await expect(page.locator('textarea')).toHaveValue(/Puis Mirabelle/)
  // Le renommage est bien parti sur le serveur (fiche et texte)
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('Puis Mirabelle')
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('"name":"Mirabelle"')
})

test('#20 : aperçu d\'une fiche au survol, derrière son interrupteur', async ({ page }) => {
  await login(page)
  // Une fiche toute neuve, créée depuis « @ », pour ne dépendre d'aucun autre test
  await page.locator('textarea').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Ensuite @Oscar')
  await page.keyboard.press('Enter')
  await page.mouse.move(5, 5)
  const name = page.locator('.mirror .nm', { hasText: 'Oscar' }).first()
  const hoverName = async () => {
    const box = (await name.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2)
  }
  // Éteint par défaut : rien au survol
  await hoverName()
  await page.waitForTimeout(600)
  await expect(page.locator('.entryPreview')).toHaveCount(0)
  // On l'allume dans Réglages > Fonctions en test
  await openMore(page)
  await page.click('.menu >> text=Réglages')
  await expect(page.locator('.panel')).toContainText('Fonctions en test')
  const sw = page.locator('.panel [role=switch][aria-label="Aperçu des fiches au survol"]')
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await page.locator('.panel').screenshot({ path: 'test-results/reglages-interrupteurs.png' })
  await page.keyboard.press('Escape')
  await hoverName()
  await expect(page.locator('.entryPreview')).toContainText('Oscar')
  await expect(page.locator('.entryPreview')).toContainText('Personnage')
  await page.screenshot({ path: 'test-results/apercu-fiche.png' })
  // Il disparaît quand la souris quitte le texte
  await page.mouse.move(5, 5)
  await expect(page.locator('.entryPreview')).toHaveCount(0)
})

test('thème sombre', async ({ page }) => {
  await login(page)
  await openMore(page)
  await page.click('.menu >> text=Réglages')
  await page.click('.panel >> text=Sombre')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.screenshot({ path: 'test-results/theme-sombre.png' })
  await page.click('.panel >> text=Clair')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('les versions sont gardées sur le serveur', async ({ page, browser }) => {
  await login(page)
  await page.locator('textarea').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Version du PC.')
  await page.keyboard.press('Control+s')
  await expect(page.locator('.toast')).toContainText('version créée')
  // Sur un autre appareil, la version est là
  const other = await (await browser.newContext()).newPage()
  await login(other)
  await openMore(other)
  await other.click('.menu >> text=Versions du chapitre')
  await expect(other.locator('.versions')).toContainText('Ctrl+S')
})

test('mot de passe oublié sans e-mail réglé : la commande de secours est indiquée', async ({ page }) => {
  await page.goto('/')
  await page.click('text=Mot de passe oublié ?')
  await expect(page.locator('.cmd')).toContainText('docker exec lookout lookout-reset')
  await page.click('text=← Retour à la connexion')
  await expect(page.locator('#l-login')).toBeVisible()
})

test('sur téléphone : tiroir des chapitres et menu des outils', async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await phone.newPage()
  await login(page)
  await expect(page.locator('.side')).not.toBeInViewport()
  await page.tap('.burger')
  await expect(page.locator('.side')).toBeInViewport()
  await page.screenshot({ path: 'test-results/mobile-tiroir.png' })
  await page.tap('.side .chap >> nth=0')
  await expect(page.locator('.side')).not.toBeInViewport()
  await page.tap('.toolsToggle')
  await expect(page.locator('.tools.open')).toBeVisible()
  await page.screenshot({ path: 'test-results/mobile-outils.png' })
  await page.tap('.tools.open button[aria-label="Plus d\'outils"]')
  await page.tap('.tools.open >> text=Réglages')
  await expect(page.locator('.tools.open')).toHaveCount(0)
  await expect(page.locator('.panel')).toBeInViewport()
  // L'appli est installable : le manifeste est servi
  const manifest = await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest.icons.length).toBeGreaterThan(1)
})

test('sur téléphone : l\'encadré « Remplacer partout » se montre après un renommage', async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })
  const page = await phone.newPage()
  await login(page)
  await page.tap('.burger')
  await page.tap('.side >> text=Personnages')
  await page.tap('.card >> text=Mirabelle')
  const name = page.locator('.bigName')
  await name.tap()
  await name.fill('Mira')
  await name.press('Enter')
  const box = page.locator('.renameBox')
  await expect(box).toContainText('« Mirabelle » apparaît')
  // Tout l'encadré doit être à l'écran, bouton compris, sans avoir à faire défiler.
  await expect(box).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: 'test-results/mobile-renommer.png' })
  await page.tap('text=Remplacer partout')
  await expect(page.locator('.small.ok')).toContainText('1 remplacement')
  await phone.close()
})

test('nouvelle page Univers (interrupteur) : fiche lisible, champs à ajouter, liens adaptés', async ({ page, browser }) => {
  await login(page)
  // Une fiche neuve, liée à aucun autre test
  await page.locator('textarea').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Le @Registre')
  await expect(page.locator('.mentions')).toContainText('+ Créer : Personnage')
  // On le crée comme objet
  await page.locator('.mentions button', { hasText: 'Objet' }).click()
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('"name":"Registre"')
  // On allume l'interrupteur (le réglage lui-même est testé avec #20)
  await page.evaluate(() => localStorage.setItem('lookout:flags', JSON.stringify({ 'univers-v2': true })))
  await page.reload()
  await expect(page.locator('textarea')).toBeVisible()
  await showTools(page)
  await page.click('.side >> text=Objets')
  await expect(page.locator('.uniPage.v2')).toBeVisible()
  await page.click('.uniList .card >> text=Registre')
  // Champs vides : des boutons « + … » ; on en ouvre un, on écrit, il se lit comme du texte
  await page.click('.evAdd >> text=+ Description')
  await page.locator('.evField textarea').fill('Cahier toilé, une ligne par heure.')
  await page.locator('.bigName').click()
  await expect(page.locator('.evField.read')).toContainText('Cahier toilé')
  // Un lien vers un personnage : exemples adaptés à un objet
  await page.click('text=+ Lier à une fiche')
  await page.locator('.relAdd select').selectOption({ label: 'Oscar (personnage)' })
  await expect(page.locator('.relAdd input')).toHaveAttribute('placeholder', /appartient à/)
  await page.click('.evAdd >> text=appartient à')
  await page.locator('.relAdd button.chip').click()
  await expect(page.locator('.v2 .rel')).toContainText('appartient à')
  await page.screenshot({ path: 'test-results/univers-v2.png' })
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('Cahier toilé')

  // Sur téléphone : la liste, puis la fiche en grand, puis retour
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await phone.addInitScript(() => localStorage.setItem('lookout:flags', JSON.stringify({ 'univers-v2': true })))
  const m = await phone.newPage()
  await login(m)
  await m.tap('.burger')
  await m.tap('.side >> text=Objets')
  await expect(m.locator('.side')).not.toBeInViewport()
  await expect(m.locator('.uniTypes')).toBeInViewport()
  await m.screenshot({ path: 'test-results/univers-v2-tel-liste.png' })
  await m.tap('.uniList .card >> text=Registre')
  await expect(m.locator('.uniList')).toBeHidden()
  await expect(m.locator('.uniBack')).toBeVisible()
  await expect(m.locator('.evHead')).toBeInViewport({ ratio: 1 })
  await m.screenshot({ path: 'test-results/univers-v2-tel-fiche.png' })
  await m.tap('.uniBack')
  await expect(m.locator('.uniList')).toBeVisible()
  await phone.close()
})

test("l'interface passe en anglais", async ({ page }) => {
  await page.goto('/')
  await page.fill('#l-login', 'camille')
  await page.fill('#l-pass', 'motdepasse123')
  await page.click('.bigBtn')
  await showTools(page)
  await page.click('.me')
  await page.click('.menu >> text=Mon compte')
  await page.click('text=English')
  await expect(page.locator('.acctNav')).toContainText('My account')
  await page.click('text=Français') // on remet le français pour la suite
})

test('fermer un projet : archiver, rouvrir, puis supprimer', async ({ page }) => {
  await login(page)
  await showTools(page)
  await page.click('text=+ Nouveau projet')
  // Renommer avec le crayon, visible à côté du nom
  await page.click('button[aria-label="Renommer le projet"]')
  await page.fill('.side input.inline', 'Essai')
  await page.keyboard.press('Enter')
  await expect(page.locator('.proj')).toHaveText('Essai')
  // Archiver depuis le menu « ⋯ » du projet
  await page.click('.projHead button[aria-label="Actions du projet"]')
  await page.click('.menu >> text=Archiver')
  await expect(page.locator('.side')).toContainText('Projets archivés (1)')
  await expect(page.locator('.proj')).not.toHaveText('Essai')
  // Rouvrir
  await page.click('text=Projets archivés (1)')
  await page.click('.archived >> text=Essai')
  await expect(page.locator('.proj')).toHaveText('Essai')
  // Supprimer : il faut retaper le nom
  await page.click('button[aria-label="Actions du projet Essai"]')
  await page.click('.menu >> text=Supprimer…')
  await page.click('text=Supprimer définitivement…')
  const del = page.locator('.dialog >> text=Supprimer pour de bon')
  await expect(del).toBeDisabled()
  await page.fill('#del-name', 'Essai')
  await del.click()
  await expect(page.locator('.dialog')).toHaveCount(0)
  await expect(page.locator('.side')).not.toContainText('Essai')
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).not.toContain('"name":"Essai"')
})

test('partager un projet en écriture avec un autre compte', async ({ page, browser }) => {
  await login(page)
  const projectName = await page.locator('.proj').innerText()
  // Camille partage son projet avec Léa, en lecture et écriture
  await page.click('.side .linkBtn')
  await page.selectOption('.shareAdd select >> nth=0', { label: 'Léa (lea)' })
  await page.selectOption('.shareAdd select >> nth=1', 'write')
  await page.locator('.dialog').getByRole('button', { name: 'Partager', exact: true }).click()
  await expect(page.locator('.shareList')).toContainText('Léa')
  await page.click('.dialog >> text=Fermer')
  await expect(page.locator('.side .linkBtn')).toHaveText('Partagé')

  // Léa le voit dans « Partagés avec moi » et y écrit
  const lea = await (await browser.newContext()).newPage()
  await login(lea, 'lea', 'motdepassedelea')
  if (await lea.locator('.tourCard').isVisible()) await lea.click('.tourCard >> text=Passer')
  await expect(lea.locator('.side')).toContainText('Partagés avec moi')
  await lea.getByRole("button", { name: `${projectName} Camille` }).click()
  const text = lea.locator('.sharedPage textarea')
  await expect(text).toHaveValue(/Elias monta au phare\./)
  await text.click()
  await lea.keyboard.press('Control+End')
  await lea.keyboard.type(' Léa ajoute une phrase.')
  await expect(lea.locator('.sharedBar')).toContainText('Tes modifications partent chez Camille', { timeout: 10_000 })
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('Léa ajoute une phrase.')

  // Pendant que Léa écrit, le chapitre est en lecture seule pour Camille
  await page.reload()
  await expect(page.locator('.lockBar')).toContainText('Léa écrit dans ce chapitre')
  await expect(page.locator('.body textarea')).toHaveAttribute('readonly', '')
  await expect(page.locator('.body textarea')).toHaveValue(/Léa ajoute une phrase\./)
})

test('#7 : une frappe refusée ne remplace pas le texte de l\'auteur', async ({ page, browser }) => {
  // Léa a ouvert le chapitre partagé avant que Camille se mette à écrire.
  const lea = await (await browser.newContext()).newPage()
  await login(lea, 'lea', 'motdepassedelea')
  if (await lea.locator('.tourCard').isVisible()) await lea.click('.tourCard >> text=Passer')
  // Le test précédent a laissé le verrou à Léa : elle le rend.
  const [share] = (await (await lea.request.get('/api/shared')).json()).shared
  const shared = await (await lea.request.get(`/api/shared/${share.ownerId}/${share.projectId}`)).json()
  for (const c of shared.project.chapters)
    await lea.request.post('/api/locks/release', { data: { ownerId: share.ownerId, projectId: share.projectId, chapterId: c.id } })
  await lea.getByRole('button', { name: `${share.name} Camille` }).click()
  const leaText = lea.locator('.sharedPage textarea')
  await expect(leaText).toHaveValue(/Léa ajoute une phrase\./)
  await expect(lea.locator('.sharedBar')).not.toHaveClass(/ro/)

  // Camille écrit à son tour (elle prend le verrou) et c'est enregistré.
  await login(page)
  const text = page.locator('.body textarea')
  await expect(text).not.toHaveAttribute('readonly', '')
  await text.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Camille reprend la main.')
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('Camille reprend la main.')

  // Léa n'a pas encore vu le verrou et tape dans sa version périmée.
  await leaText.click()
  await lea.keyboard.press('Control+End')
  await lea.keyboard.type(' Frappe périmée de Léa.')
  // Le serveur refuse sa frappe : elle voit que Camille écrit, en lecture seule.
  await expect(lea.locator('.sharedBar')).toContainText('Camille écrit dans ce chapitre', { timeout: 10_000 })
  await expect(lea.locator('.sharedBar')).toHaveClass(/ro/)
  // Sa page se recharge avec le texte de Camille, et rien n'a été écrasé.
  await expect(leaText).toHaveValue(/Camille reprend la main\./)
  await expect(leaText).not.toHaveValue(/Frappe périmée de Léa/)
  const lib = await serverLibrary(page)
  expect(lib).toContain('Camille reprend la main.')
  expect(lib).not.toContain('Frappe périmée de Léa')
})

// Sélectionne un passage d'un textarea (comme à la souris).
const selectText = async (page: Page, selector: string, passage: string) => {
  await page.locator(selector).evaluate((el: HTMLTextAreaElement, p) => {
    el.focus()
    const i = el.value.indexOf(p)
    el.setSelectionRange(i, i + p.length)
  }, passage)
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowRight')
}

test('#21 : le relecteur commente un passage, l\'auteur répond et règle', async ({ page, browser }) => {
  // Léa relit le projet partagé et commente un passage.
  const lea = await (await browser.newContext()).newPage()
  await login(lea, 'lea', 'motdepassedelea')
  if (await lea.locator('.tourCard').isVisible()) await lea.click('.tourCard >> text=Passer')
  const [share] = (await (await lea.request.get('/api/shared')).json()).shared
  await lea.getByRole('button', { name: `${share.name} Camille` }).click()
  const panel = lea.locator('.sharedPage .comments')
  await expect(panel.getByRole('button', { name: '+ Commenter la sélection' })).toBeDisabled()
  await selectText(lea, '.sharedPage textarea', 'Camille reprend la main.')
  await panel.getByRole('button', { name: '+ Commenter la sélection' }).click()
  await panel.getByLabel('Ton commentaire').fill('Un peu abrupt, non ?')
  await panel.getByRole('button', { name: 'Envoyer' }).click()
  await expect(panel.locator('.cmtThread')).toContainText('Un peu abrupt, non ?')
  await expect(panel.locator('.cmtThread')).toContainText('Camille reprend la main.')
  // Le commentaire ne touche pas au texte.
  expect(await serverLibrary(page)).not.toContain('Un peu abrupt')

  // Camille le voit dans sa marge, ouvre le fil, répond et le règle.
  await login(page)
  await expect(page.locator('.marginNotes')).toContainText('Léa', { timeout: 10_000 })
  await openMore(page)
  await page.getByRole('menuitem', { name: 'Commentaires des relecteurs' }).click()
  const mine = page.locator('aside.comments')
  await expect(mine.locator('.cmtThread')).toContainText('Un peu abrupt, non ?')
  await mine.getByLabel('Répondre').fill('Voulu : on change de point de vue.')
  await mine.getByRole('button', { name: 'Répondre', exact: true }).click()
  await expect(mine.locator('.cmtThread')).toContainText('Voulu : on change de point de vue.')
  await mine.getByRole('button', { name: 'Marquer comme réglé' }).click()
  await expect(mine.locator('.cmtThread')).toHaveCount(0)
  await expect(mine).toContainText('Réglés (1)')

  // Léa voit la réponse et le fil réglé.
  await lea.reload()
  await lea.getByRole('button', { name: `${share.name} Camille` }).click()
  await lea.locator('.sharedPage .comments').getByRole('button', { name: /Réglés \(1\)/ }).click()
  await expect(lea.locator('.sharedPage .comments .cmtThread')).toContainText('Voulu : on change de point de vue.')
})

test('palette de commandes : renommer le projet sans chercher où', async ({ page }) => {
  await login(page)
  await page.locator('textarea').click()
  await page.keyboard.press('Control+p')
  await expect(page.locator('.palette')).toBeVisible()
  await page.keyboard.type('renom')
  await expect(page.locator('.palItem')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page.locator('.palette')).toHaveCount(0)
  await page.fill('.side input.inline', 'Les signaux')
  await page.keyboard.press('Enter')
  await expect(page.locator('.proj')).toHaveText('Les signaux')
  // Thème : sans accent, ça marche aussi
  await page.keyboard.press('Control+p')
  await page.keyboard.type('theme')
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-theme', /dark|light/)
  // Échap ferme la palette sans rien faire
  await page.keyboard.press('Control+p')
  await page.keyboard.press('Escape')
  await expect(page.locator('.palette')).toHaveCount(0)
})

test("exercice d'écriture : l'énoncé reste au-dessus du texte", async ({ page }) => {
  await login(page)
  await showTools(page)
  await page.click('text=+ Nouvel exercice')
  const dialog = page.locator('.exerciseDialog')
  await dialog.getByLabel('Titre').fill("L'escalier")
  await dialog.getByLabel('Point de départ').fill('Quelqu\'un descend un escalier qui ne finit pas.')
  await dialog.getByLabel('Contraintes (une par ligne)').fill('Un seul lieu\nÀ la première personne')
  await dialog.getByLabel('Objectif de mots').fill('4000')
  await dialog.getByRole('button', { name: "Créer l'exercice" }).click()
  // Le projet est créé et ouvert, l'énoncé est au-dessus du texte
  await expect(page.locator('.proj')).toHaveText("L'escalier")
  const brief = page.locator('.brief')
  await expect(brief).toContainText('Quelqu\'un descend un escalier')
  await expect(brief).toContainText('0 / 2 contraintes')
  await brief.getByLabel('Un seul lieu').check()
  await expect(brief).toContainText('1 / 2 contraintes')
  // Replier en une ligne
  await page.click('.briefTitle')
  await expect(brief).not.toContainText('Point de départ')
  // Il apparaît dans la partie Exercices, pas dans Projets
  await expect(page.locator('.exercises')).toContainText("L'escalier")
  // Et c'est bien enregistré sur le serveur
  await expect.poll(() => serverLibrary(page), { timeout: 10_000 }).toContain('"premise":"Quelqu\'un descend un escalier qui ne finit pas."')
})

test('#32 : un onglet qui revient au premier plan se met à jour sans F5', async ({ page, browser }) => {
  await login(page)
  // Un second appareil écrit une phrase
  const other = await (await browser.newContext()).newPage()
  await login(other)
  await other.locator('textarea').click()
  await other.keyboard.press('Control+End')
  await other.keyboard.type(' La brume monta du lac.')
  await expect.poll(() => serverLibrary(other), { timeout: 10_000 }).toContain('La brume monta du lac.')
  // Le premier onglet ne l'a pas encore…
  await expect(page.locator('textarea')).not.toHaveValue(/La brume monta du lac\./)
  // …jusqu'à ce qu'il revienne au premier plan
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('textarea')).toHaveValue(/La brume monta du lac\./, { timeout: 5_000 })
})

test("#29 #30 : état du serveur et nouvelle version pour l'admin", async ({ page }) => {
  await login(page)
  await showTools(page)
  await page.click('.me')
  await page.click('.menu >> text=Administration')
  // L'administration s'ouvre sur l'état du serveur : cinq contrôles colorés.
  await expect(page.getByRole('heading', { name: 'État du serveur' })).toBeVisible()
  await expect(page.locator('.statusRow')).toHaveCount(5)
  await expect(page.locator('.statusRow[data-check="https"]')).toHaveClass(/warn/) // HTTP, mais en local
  await expect(page.locator('.statusRow[data-check="mail"]')).toContainText('Régler l\'envoi')
  await expect(page.locator('.statusRow[data-check="disk"]')).toContainText('libres sur')
  // Une release plus récente (fausse, voir playwright.config.ts) est trouvée.
  await page.click('text=Vérifier maintenant')
  await expect(page.locator('.updateCard .notice')).toContainText('Lookout 99.1.0 est disponible.')
  await expect(page.locator('.updateCard .cmd')).toContainText('docker compose pull')
  // Au chargement suivant, un lien le signale en bas de la colonne, et y mène.
  await page.reload()
  await page.click('.sideVersion .newVersion')
  await expect(page.locator('.updateCard')).toContainText('Nouvelle version 99.1.0')
  // Coupée, la vérification ne signale plus rien.
  await page.click('[role=switch][aria-label="Chercher une nouvelle version chaque jour"]')
  await expect(page.locator('.updateCard .notice')).toHaveCount(0)
  await expect(page.locator('.sideVersion .newVersion')).toHaveCount(0) // la colonne suit tout de suite
  await page.reload()
  await expect(page.locator('.sideVersion')).toBeVisible()
  await expect(page.locator('.sideVersion .newVersion')).toHaveCount(0)
})

test('#22 #23 #24 : comparer deux versions, statut dans la colonne, export EPUB', async ({ page }) => {
  await login(page)
  // #22 : une version, puis un changement, puis la comparaison avec maintenant.
  const text = page.locator('.body textarea')
  await text.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' Le vent tombait.')
  await page.keyboard.press('Control+s')
  await expect(page.locator('.toast')).toContainText('version créée')
  await page.keyboard.press('Control+End')
  for (let i = 0; i < 'tombait.'.length; i++) await page.keyboard.press('Backspace')
  await page.keyboard.type('se levait.')
  await openMore(page)
  await page.click('.menu >> text=Versions du chapitre')
  await page.locator('.versions li >> nth=1').getByRole('button', { name: 'Comparer' }).click()
  const diff = page.locator('.preview.diff')
  await expect(diff.locator('del')).toContainText('tombait.')
  await expect(diff.locator('ins')).toContainText('se levait.')
  await expect(page.locator('.cmpStats')).toContainText('+2 mots')
  await page.click('.panel >> text=Retour')
  await page.keyboard.press('Escape')

  // #23 : la pastille du chapitre suit le statut choisi dans la colonne.
  const dot = page.locator('.chapters li.on .stDot')
  await expect(dot).toHaveAttribute('aria-label', 'Brouillon')
  await page.locator('.chapters li.on .stSelect').selectOption('relire')
  await expect(dot).toHaveAttribute('aria-label', 'À relire')
  await expect.poll(() => serverLibrary(page)).toContain('"status":"relire"')

  // #24 : l'export EPUB donne un vrai fichier .epub (un ZIP qui commence par « mimetype »).
  await openMore(page)
  await page.click('.menu >> text=Exporter')
  await page.click('.panel >> text=.epub')
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('.panel .pbtn')])
  expect(download.suggestedFilename()).toMatch(/\.epub$/)
  const bytes = readFileSync(await download.path())
  expect(bytes.subarray(30, 38).toString()).toBe('mimetype')
  expect(bytes.subarray(38, 58).toString()).toBe('application/epub+zip')
})
