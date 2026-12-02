// Le parcours principal de Lookout, dans un vrai navigateur.
import { expect, test, type Page } from '@playwright/test'

test.describe.configure({ mode: 'serial' })

// Fait revenir les outils (ils se cachent pendant qu'on écrit).
const showTools = async (page: Page) => {
  await page.mouse.move(10, 10)
  await page.mouse.move(400, 300)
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
