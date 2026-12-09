import { test, expect, type Page } from '@playwright/test'

// INC-55: theme preview cards, accent colour and density, with a live preview.
const password = 'Passw0rd123!'

async function openSettings(page: Page) {
  const email = `appearance-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  await page.goto('/#settings')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
}

// Lower-cased: the production build minifies '#00857A' to '#00857a'.
const cssVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(), name)

test.describe('INC-55: appearance settings', () => {
  test('each theme is a preview card in its own colours; the chosen one is marked', async ({ page }) => {
    await openSettings(page)
    const backgrounds = await page.evaluate(() =>
      ['aurora-dark', 'aurora-light', 'midnight', 'sunset', 'forest'].map((id) => {
        const preview = document.querySelector(`[data-testid="settings-theme-${id}"] [data-theme="${id}"]`) as HTMLElement
        return getComputedStyle(preview).backgroundColor
      }),
    )
    expect(new Set(backgrounds).size).toBe(5)

    await page.getByTestId('settings-theme-forest').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'forest')
    await expect(page.getByTestId('settings-theme-forest')).toHaveAttribute('data-selected', 'true')
    await expect(page.getByRole('radio', { name: 'Forest' })).toBeChecked()
  })

  test('an accent colour applies at once, stays after reload, and Theme default brings back the theme accent', async ({ page }) => {
    await openSettings(page)
    await page.getByTestId('settings-theme-aurora-light').click()
    const themeAccent = await cssVar(page, '--primary-color')

    await page.getByTestId('settings-accent-teal').click()
    await expect.poll(() => cssVar(page, '--primary-color')).toBe('#00857a')
    expect(await cssVar(page, '--link-color')).toBe('#0f766e')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'teal')
    await expect(page.getByRole('radio', { name: 'Teal' })).toBeChecked()

    // Dark themes get the lighter link colour of the same accent.
    await page.getByTestId('settings-theme-midnight').click()
    await expect.poll(() => cssVar(page, '--link-color')).toBe('#5eead4')

    await page.getByTestId('settings-theme-aurora-light').click()
    await page.getByTestId('settings-accent-default').click()
    await expect.poll(() => cssVar(page, '--primary-color')).toBe(themeAccent)
  })

  test('Compact makes the spacing smaller', async ({ page }) => {
    await openSettings(page)
    const sectionPadding = () =>
      page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="settings-section-appearance"] > *')!).paddingTop)
    const comfortable = parseFloat(await sectionPadding())

    await page.getByTestId('settings-density-compact').click()
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
    const compact = parseFloat(await sectionPadding())
    expect(compact).toBeLessThan(comfortable)

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  })

  test('accent and density are set before the app script runs', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('clubconnect_accent', 'pink')
      localStorage.setItem('clubconnect_density', 'compact')
    })
    await page.route(/\.(js|tsx?|mjs)(\?.*)?$/, (route) => route.abort())
    await page.goto('/#login')
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'pink')
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  })

  test('the quick theme list in the avatar menu stays available', async ({ page }) => {
    await openSettings(page)
    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('user-menu-theme').click()
    await page.getByTestId('theme-option-sunset').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sunset')
    await expect(page.getByTestId('settings-theme-sunset')).toHaveAttribute('data-selected', 'true')
  })
})
