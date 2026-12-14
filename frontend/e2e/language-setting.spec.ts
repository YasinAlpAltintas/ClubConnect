import { test, expect, type Page } from '@playwright/test'

// INC-57: the language is chosen in Settings or in the avatar menu, saved to the account,
// and applied after logging in on another device.
const password = 'Passw0rd123!'

async function newMember(page: Page) {
  const email = `lang-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  return email
}

async function logIn(page: Page, email: string, hash = '#login') {
  await page.goto(`/${hash}`)
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
}

async function savedLanguage(page: Page, email: string) {
  const { token } = await (await page.request.post('/api/auth/login', { data: { email, password } })).json()
  const prefs = await (await page.request.get('/api/auth/me/preferences', { headers: { Authorization: `Bearer ${token}` } })).json()
  return prefs.language as string | null
}

test.describe('INC-57: language setting', () => {
  test('Settings offers English and Dutch, and the choice is saved to the account', async ({ page }) => {
    const email = await newMember(page)
    await logIn(page, email, '#settings')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')

    const section = page.getByTestId('settings-section-language')
    await expect(section.getByRole('radio', { name: 'English' })).toBeChecked()
    await section.getByRole('radio', { name: 'Nederlands' }).check()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Instellingen')
    await expect.poll(() => savedLanguage(page, email)).toBe('nl-BE')
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl-BE')

    // This device remembers it: a reload starts in Dutch.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Instellingen')
  })

  test('a visitor keeps their language after a reload', async ({ page }) => {
    await page.goto('/#login')
    await page.evaluate(() => localStorage.setItem('clubconnect_language', 'nl-BE'))
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl-BE')
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Welcome back')
  })

  test('the quick control in the avatar menu also saves, and another device follows', async ({ browser }) => {
    const first = await browser.newContext()
    const page = await first.newPage()
    const email = await newMember(page)
    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('user-menu-language').click()
    await expect(page.getByRole('heading', { name: 'Mijn clubs' })).toBeVisible()
    await expect.poll(() => savedLanguage(page, email)).toBe('nl-BE')
    await first.close()

    const second = await browser.newContext()
    const other = await second.newPage()
    await logIn(other, email)
    await expect(other.getByRole('heading', { name: 'Mijn clubs' })).toBeVisible()
    await expect(other.locator('html')).toHaveAttribute('lang', 'nl-BE')
    await second.close()
  })
})
