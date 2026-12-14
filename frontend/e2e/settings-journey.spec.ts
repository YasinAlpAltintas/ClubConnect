import { test, expect, type Page } from '@playwright/test'

// INC-60: one journey through Settings. All five themes, reduce motion and the language are changed;
// the choices must survive a reload and a new login on a clean browser.
const password = 'Passw0rd123!'
const THEMES = ['aurora-dark', 'aurora-light', 'midnight', 'sunset', 'forest'] as const
const LIGHT = new Set(['aurora-light', 'sunset'])

async function logIn(page: Page, email: string, hash = '#login') {
  await page.goto(`/${hash}`)
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
}

async function expectSettings(page: Page, theme: string) {
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', theme)
  await expect(html).toHaveAttribute('data-motion', 'reduce')
  await expect(html).toHaveAttribute('lang', 'nl-BE')
}

test('INC-60: themes, reduce motion and language are kept after a reload and a new login', async ({ browser }) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  const email = `journey-${Date.now()}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })

  await logIn(page, email)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

  // Open Settings from the avatar menu.
  await page.getByTestId('user-menu-btn').click()
  await page.getByTestId('user-menu-settings').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')

  // Every theme applies at once, with the matching light or dark mode.
  const html = page.locator('html')
  for (const theme of THEMES) {
    await page.getByTestId(`settings-theme-${theme}`).click()
    await expect(html).toHaveAttribute('data-theme', theme)
    await expect(html).toHaveClass(LIGHT.has(theme) ? /theme-light/ : /dark/)
    await expect(page.getByTestId(`settings-theme-${theme}`)).toHaveAttribute('data-selected', 'true')
  }

  await page.getByTestId('settings-motion-on').click()
  await page.getByTestId('settings-section-language').getByRole('radio', { name: 'Nederlands' }).check()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Instellingen')
  await expectSettings(page, 'forest')

  // Wait until the account holds the last change before leaving.
  const { token } = await (await page.request.post('/api/auth/login', { data: { email, password } })).json()
  await expect
    .poll(async () => {
      const prefs = await (await page.request.get('/api/auth/me/preferences', { headers: { Authorization: `Bearer ${token}` } })).json()
      return `${prefs.theme} ${prefs.reduceMotion} ${prefs.language}`
    })
    .toBe('forest on nl-BE')

  // 1. Reload.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Instellingen')
  await expectSettings(page, 'forest')
  await expect(page.getByTestId('settings-motion-on').getByRole('radio')).toBeChecked()

  // 2. Log out and in again on the same browser.
  await page.getByTestId('user-menu-btn').click()
  await page.getByTestId('header-logout-btn').click()
  await logIn(page, email)
  await expect(page.getByRole('heading', { name: 'Mijn clubs' })).toBeVisible()
  await expectSettings(page, 'forest')
  await context.close()

  // 3. Log in on a clean browser: everything comes from the account.
  const fresh = await browser.newContext()
  const other = await fresh.newPage()
  await logIn(other, email)
  await expect(other.getByRole('heading', { name: 'Mijn clubs' })).toBeVisible()
  await expectSettings(other, 'forest')
  await fresh.close()
})
