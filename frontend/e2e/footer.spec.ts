import { test, expect } from '@playwright/test'

// INC-67: a footer with basic information and links on public pages, a small one inside the app.
test.describe('INC-67: Footer with basic information and links', () => {
  const password = 'Passw0rd123!'

  test('login, register and landing show the footer; its links open a placeholder page', async ({ page }) => {
    for (const hash of ['#login', '#register', '']) {
      await page.goto(`/${hash}`)
      const footer = page.getByTestId('site-footer')
      await expect(footer).toContainText(`© ${new Date().getFullYear()} ClubConnect`)
      for (const name of ['Privacy', 'Terms', 'Contact']) {
        await expect(footer.getByRole('link', { name })).toBeVisible()
      }
    }

    // On a short page the footer sits at the bottom of the screen.
    await page.setViewportSize({ width: 1280, height: 1400 })
    await page.goto('/#login')
    const box = await page.getByTestId('site-footer').boundingBox()
    expect(box!.y + box!.height).toBeGreaterThanOrEqual(1400 - 1)

    // A footer link opens a simple page instead of a broken link; Back returns to the login page.
    await page.getByTestId('footer-link-terms').click()
    await expect(page).toHaveURL(/#terms$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terms')
    await expect(page.getByTestId('info-page-terms')).toContainText('being written')
    await page.getByTestId('info-page-back').click()
    await expect(page.locator('#email')).toBeVisible()

    // Dutch.
    await page.getByTestId('language-toggle').click()
    await expect(page.getByTestId('site-footer').getByRole('link', { name: 'Voorwaarden' })).toBeVisible()
  })

  test('inside the app a small footer shows © and the app version', async ({ page, request }) => {
    const email = `footer-${Date.now()}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })

    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

    const footer = page.getByTestId('app-footer')
    await expect(footer).toContainText('ClubConnect')
    await expect(footer.getByTestId('app-version')).toHaveText(/Version \d+\.\d+\.\d+/)
    await expect(page.getByTestId('site-footer')).toHaveCount(0)
  })
})
