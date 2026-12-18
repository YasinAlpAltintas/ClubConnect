import { test, expect } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

// INC-73: a club's logo or a photo of the place replaces the colour avatar.
test('an admin uploads a logo; it shows on the club page, the sidebar and the club card; Remove brings the colour back', async ({ page, request }) => {
  const password = 'Passw0rd123!'
  const email = `club-logo-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await request.post('/api/auth/register', { data: { email, password } })
  const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
  const club = await (
    await request.post('/api/clubs', {
      headers: { Authorization: `Bearer ${token}` },
      data: { name: `Logo Club ${Date.now() % 100000}`, type: 'sport', address: 'Sportkot', colour: 'green', contactEmail: 'board@logo.be' },
    })
  ).json()

  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
  await page.getByTestId(`enter-dashboard-${club.id}`).click()
  await expect(page.getByTestId('dashboard-club-avatar')).toHaveClass(/bg-club-5/)

  await page.getByTestId('sidebar-club-details').click()
  const dialog = page.getByTestId('club-details-dialog')
  await dialog.getByTestId('club-logo-input').setInputFiles(path.join(here, 'fixtures', 'poster.png'))
  await expect(dialog.getByTestId('club-logo-preview')).toBeVisible()
  await dialog.getByTestId('club-details-save').click()
  await expect(dialog).toHaveCount(0)

  await expect(page.getByTestId('dashboard-club-avatar')).toHaveAttribute('data-logo', 'true')
  await expect(page.getByTestId('club-sidebar').getByTestId(`club-avatar-${club.id}`)).toHaveAttribute('data-logo', 'true')

  // Stored small, as an image the server recognised.
  const logo = await request.get(`/api/clubs/${club.id}/logo`, { headers: { Authorization: `Bearer ${token}` } })
  expect(logo.ok()).toBe(true)
  expect(logo.headers()['content-type']).toMatch(/^image\/(webp|png|jpeg)/)
  expect((await logo.body()).length).toBeLessThanOrEqual(1024 * 1024)

  await page.getByTestId('back-to-lobby-btn').click()
  await expect(page.getByTestId(`club-card-${club.id}`).getByTestId(`club-avatar-${club.id}`)).toHaveAttribute('data-logo', 'true')

  // Remove: the colour comes back.
  await page.getByTestId(`enter-dashboard-${club.id}`).click()
  await page.getByTestId('sidebar-club-details').click()
  await dialog.getByTestId('club-logo-remove').click()
  await dialog.getByTestId('club-details-save').click()
  await expect(page.getByTestId('dashboard-club-avatar')).toHaveClass(/bg-club-5/)
})
