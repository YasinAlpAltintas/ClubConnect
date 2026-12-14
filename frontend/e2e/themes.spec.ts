import { test, expect, type Page } from '@playwright/test'

// INC-51: five themes, or follow the system setting.
const password = 'Passw0rd123!'
const THEMES = ['aurora-dark', 'aurora-light', 'midnight', 'sunset', 'forest'] as const

async function logInNewUser(page: Page) {
  const email = `themes-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Theme Tester' } })
  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
}

const html = (page: Page) => page.locator('html')
const pageBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

test.describe('INC-51: choose a theme', () => {
  test('the avatar menu offers System plus five themes; each applies instantly and stays after reload', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await logInNewUser(page)

    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('user-menu-theme').click()
    await expect(page.getByRole('menuitemradio')).toHaveText([
      'System',
      'Aurora Dark',
      'Aurora Light',
      'Midnight',
      'Sunset',
      'Forest',
    ])
    await expect(page.getByTestId('theme-option-system')).toHaveAttribute('aria-checked', 'true')

    const backgrounds = new Set<string>()
    let previous = await pageBackground(page)
    for (const id of THEMES) {
      await page.getByTestId(`theme-option-${id}`).click()
      await expect(html(page)).toHaveAttribute('data-theme', id)
      await expect(page.getByTestId(`theme-option-${id}`)).toHaveAttribute('aria-checked', 'true')
      // The background fades for 150ms; wait until it has settled on the new colour.
      if (id !== 'aurora-dark') await expect.poll(() => pageBackground(page)).not.toBe(previous)
      await page.waitForTimeout(200)
      previous = await pageBackground(page)
      backgrounds.add(previous)
    }
    // Every theme has its own page background.
    expect(backgrounds.size).toBe(THEMES.length)

    // The last choice (Forest) is kept after a reload, without a round trip through another theme.
    await page.reload()
    await expect(html(page)).toHaveAttribute('data-theme', 'forest')
  })

  test('System follows the OS setting and updates live', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/#login')
    await expect(html(page)).toHaveAttribute('data-theme', 'aurora-light')

    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(html(page)).toHaveAttribute('data-theme', 'aurora-dark')
  })

  test('the stored theme is set before the app script runs (no flash), and old values carry over', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('clubconnect_theme', 'light'))
    // Block every script file: only the small inline script in index.html can set the theme.
    await page.route(/\.(js|tsx?|mjs)(\?.*)?$/, (route) => route.abort())
    await page.goto('/#login')
    await expect(html(page)).toHaveAttribute('data-theme', 'aurora-light')

  })

  test('a stored theme is shown on the first paint of the app', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('clubconnect_theme', 'sunset'))
    await page.goto('/#register')
    await expect(html(page)).toHaveAttribute('data-theme', 'sunset')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account')
  })

  test('the quick toggle on the login page switches between Aurora Dark and Aurora Light', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('clubconnect_theme', 'midnight')
        sessionStorage.setItem('seeded', '1')
      }
    })
    await page.goto('/#login')
    await expect(html(page)).toHaveAttribute('data-theme', 'midnight')
    await page.getByTestId('theme-toggle').click()
    await expect(html(page)).toHaveAttribute('data-theme', 'aurora-light')
    await page.getByTestId('theme-toggle').click()
    await expect(html(page)).toHaveAttribute('data-theme', 'aurora-dark')
  })

  test('theme names are in Dutch', async ({ page }) => {
    await logInNewUser(page)
    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('user-menu-language').click()
    await page.getByTestId('user-menu-theme').click()
    await expect(page.getByTestId('theme-option-system')).toHaveText('Systeem')
    await expect(page.getByTestId('theme-option-midnight')).toHaveText('Middernacht')
    await expect(page.getByTestId('theme-option-forest')).toHaveText('Bos')
    await page.getByTestId('user-menu-language').click()
  })
})
