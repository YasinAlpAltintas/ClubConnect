import { test, expect, type Page } from '@playwright/test'

// INC-54: a dedicated Settings page.
const password = 'Passw0rd123!'

async function newMember(page: Page) {
  const email = `settings-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  const { token } = await (await page.request.post('/api/auth/login', { data: { email, password } })).json()
  return { email, token: token as string }
}

async function logIn(page: Page, email: string) {
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
}

async function openSettingsFromMenu(page: Page) {
  await page.getByTestId('user-menu-btn').click()
  await page.getByTestId('user-menu-settings').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
}

test.describe('INC-54: Settings page', () => {
  test('opens from the avatar menu, has four sections, and Back returns to the page it came from', async ({ page }) => {
    const { email, token } = await newMember(page)
    const club = await (
      await page.request.post('/api/clubs', { headers: { Authorization: `Bearer ${token}` }, data: { name: 'Settings Club' } })
    ).json()

    await page.goto('/#login')
    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

    // From the lobby.
    await openSettingsFromMenu(page)
    await expect(page).toHaveURL(/#settings$/)
    for (const name of ['Appearance', 'Motion & accessibility', 'Language', 'Profile & account']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
    }
    await expect(page.getByLabel('Display name')).toHaveValue('Ada Lovelace')
    await expect(page.getByTestId('account-email')).toContainText(`Current address: ${email}`)
    await expect(page).toHaveTitle('Settings – ClubConnect')
    await page.getByTestId('settings-back').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

    // From a club dashboard.
    await page.goto(`/#dashboard/${club.id}`)
    await expect(page.getByTestId('sidebar-club-name')).toHaveText('Settings Club')
    await openSettingsFromMenu(page)
    await page.getByTestId('settings-back').click()
    await expect(page).toHaveURL(new RegExp(`#dashboard/${club.id}$`))
  })

  test('theme and language can be changed on the page', async ({ page }) => {
    const { email } = await newMember(page)
    await page.goto('/#login')
    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await openSettingsFromMenu(page)

    await page.getByTestId('settings-theme-sunset').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sunset')

    await page.getByRole('radio', { name: 'Nederlands' }).check()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Instellingen')
    await expect(page.getByRole('heading', { level: 2, name: 'Weergave' })).toBeVisible()
    await page.getByRole('radio', { name: 'English' }).check()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
  })

  test('visitors who are not logged in go to the login page, and land on Settings after logging in', async ({ page }) => {
    const { email } = await newMember(page)
    await page.goto('/#settings')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Welcome back/)
    await expect(page.getByTestId('settings-page')).toHaveCount(0)

    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
  })

  test('works at 400px wide without sideways scrolling', async ({ page }) => {
    const { email } = await newMember(page)
    await page.setViewportSize({ width: 400, height: 800 })
    await page.goto('/#login')
    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await openSettingsFromMenu(page)

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    await page.getByTestId('settings-nav-account').click()
    await expect(page.getByRole('heading', { level: 2, name: 'Profile & account' })).toBeInViewport()
  })
})
