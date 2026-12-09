import { test, expect } from '@playwright/test'

// INC-66: the ClubConnect logo in the top bar, on login and register, in the footer and as favicon.
test.describe('INC-66: Logo', () => {
  test('the logo shows on the landing page (top bar and footer), login and register (TC-66-01, TC-66-03)', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('app-logo').first()).toBeVisible()
    await expect(page.getByTestId('footer-logo')).toContainText('ClubConnect')

    await page.goto('/#login')
    await expect(page.getByTestId('app-logo')).toBeVisible()

    await page.goto('/#register')
    await expect(page.getByTestId('app-logo')).toBeVisible()
  })

  test('the browser tab uses the logo as SVG favicon with the title ClubConnect (TC-66-03)', async ({ page, request }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/^ClubConnect/)
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg')

    const favicon = await request.get('/favicon.svg')
    expect(favicon.ok()).toBe(true)
    expect(await favicon.text()).toContain('<title>ClubConnect</title>')
  })

  test('the logo works in the light and the dark theme (TC-66-02)', async ({ page }) => {
    await page.goto('/#login')
    const logo = page.getByTestId('app-logo')
    await expect(logo).toBeVisible()
    const fillBefore = await logo.locator('rect').evaluate((el) => getComputedStyle(el).fill)

    await page.getByRole('button', { name: /theme|thema|light|dark|licht|donker/i }).first().click()
    await expect(logo).toBeVisible()
    const fillAfter = await logo.locator('rect').evaluate((el) => getComputedStyle(el).fill)

    expect(fillBefore).not.toBe('')
    expect(fillAfter).not.toBe(fillBefore)
  })
})
