import { test, expect } from '@playwright/test'

// INC-102: ClubConnect is an installable web app.
test.describe('INC-102: Install the app', () => {
  const password = 'Passw0rd123!'

  test('the manifest and icons are served, and the user menu explains how to install', async ({ page, request }) => {
    const manifest = await (await request.get('/manifest.webmanifest')).json()
    expect(manifest).toMatchObject({ name: 'ClubConnect', display: 'standalone', start_url: '/' })
    for (const icon of manifest.icons as { src: string }[]) {
      const res = await request.get(icon.src)
      expect(res.ok(), icon.src).toBe(true)
      expect(res.headers()['content-type']).toContain('image/png')
    }
    expect((await request.get('/sw.js')).ok()).toBe(true)

    const email = `install-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    await page.goto('/#login')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)

    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('user-menu-install').click()
    const dialog = page.getByTestId('install-app-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTestId('install-steps-ios')).toContainText('Add to Home Screen')
    await expect(dialog.getByTestId('install-steps-android')).toContainText('Install app')
    await expect(dialog.getByTestId('install-steps-desktop')).toContainText('Chrome or Edge')
    await expect(dialog.getByTestId('install-ios-push-note')).toBeVisible()
    await dialog.getByTestId('install-app-close').click()
    await expect(dialog).toHaveCount(0)
  })
})
