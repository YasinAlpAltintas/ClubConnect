import { test, expect, type Browser, type Page } from '@playwright/test'

// INC-58: appearance and language preferences are saved to the account and follow the member.
const password = 'Passw0rd123!'

async function newMember(page: Page) {
  const email = `prefs-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  return email
}

async function logIn(page: Page, email: string, hash = '#login') {
  await page.goto(`/${hash}`)
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
}

async function tokenFor(page: Page, email: string) {
  const res = await page.request.post('/api/auth/login', { data: { email, password } })
  return (await res.json()).token as string
}

async function freshDevice(browser: Browser) {
  const context = await browser.newContext()
  return { context, page: await context.newPage() }
}

test.describe('INC-58: preferences follow the member', () => {
  test('choices made on one device are applied after logging in on another', async ({ browser }) => {
    const first = await freshDevice(browser)
    const email = await newMember(first.page)
    await logIn(first.page, email, '#settings')
    await expect(first.page.getByRole('heading', { level: 1 })).toHaveText('Settings')

    await first.page.getByTestId('settings-theme-forest').click()
    await first.page.getByTestId('settings-accent-orange').click()
    await first.page.getByTestId('settings-density-compact').click()
    await first.page.getByRole('radio', { name: 'Nederlands' }).check()
    await expect(first.page.getByRole('heading', { level: 1 })).toHaveText('Instellingen')

    // Wait until the account holds all four changes.
    const token = await tokenFor(first.page, email)
    await expect
      .poll(async () => {
        const prefs = await (await first.page.request.get('/api/auth/me/preferences', { headers: { Authorization: `Bearer ${token}` } })).json()
        return [prefs.theme, prefs.accent, prefs.density, prefs.language].join(' ')
      })
      .toBe('forest orange compact nl-BE')
    await first.context.close()

    // A second device with nothing stored.
    const second = await freshDevice(browser)
    await logIn(second.page, email)
    await expect(second.page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    const html = second.page.locator('html')
    await expect(html).toHaveAttribute('data-theme', 'forest')
    await expect(html).toHaveAttribute('data-accent', 'orange')
    await expect(html).toHaveAttribute('data-density', 'compact')
    await expect(second.page.getByRole('heading', { name: 'Mijn clubs' })).toBeVisible()
    await second.context.close()
  })

  test('a new account keeps what this device already had', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('clubconnect_theme', 'sunset')
        sessionStorage.setItem('seeded', '1')
      }
    })
    const email = await newMember(page)
    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sunset')

    const token = await tokenFor(page, email)
    const prefs = await (await page.request.get('/api/auth/me/preferences', { headers: { Authorization: `Bearer ${token}` } })).json()
    expect(prefs.theme).toBe('sunset')
    expect(prefs.updatedAtUtc).not.toBeNull()
  })

  test('if saving fails, the change is undone and an error is shown', async ({ page }) => {
    const email = await newMember(page)
    await logIn(page, email, '#settings')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
    const before = await page.locator('html').getAttribute('data-theme')

    await page.route('**/api/auth/me/preferences', (route) =>
      route.request().method() === 'PATCH' ? route.fulfill({ status: 500, body: '{}' }) : route.continue(),
    )
    await page.getByTestId('settings-theme-midnight').click()
    await expect(page.getByTestId('preferences-save-error')).toBeVisible()
    await expect(page.getByTestId('preferences-save-error')).toContainText('could not be saved')
    await expect(page.locator('html')).toHaveAttribute('data-theme', before ?? '')
    await expect(page.getByTestId('settings-theme-midnight')).toHaveAttribute('data-selected', 'false')
  })

  test('API: invalid values get a clear 400, no token gets 401', async ({ request }) => {
    const email = `prefs-api-${Date.now()}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()

    const bad = await request.patch('/api/auth/me/preferences', {
      headers: { Authorization: `Bearer ${token}` },
      data: { theme: 'neon' },
    })
    expect(bad.status()).toBe(400)
    expect((await bad.json()).detail).toContain("'neon' is not a valid theme")

    expect((await request.get('/api/auth/me/preferences')).status()).toBe(401)
  })
})
