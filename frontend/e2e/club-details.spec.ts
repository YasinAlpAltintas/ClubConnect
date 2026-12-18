import { test, expect } from '@playwright/test'

// INC-71: admins add or change the club's details later, in "Club details".
test('an admin adds details to an older club; members see them on the overview', async ({ page, request }) => {
  const password = 'Passw0rd123!'
  const email = `club-details-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await request.post('/api/auth/register', { data: { email, password } })
  const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
  // A club made the old way: only a name.
  const club = await (await request.post('/api/clubs', { headers: { Authorization: `Bearer ${token}` }, data: { name: `Old Club ${Date.now() % 100000}` } })).json()

  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
  await page.getByTestId(`enter-dashboard-${club.id}`).click()
  await expect(page.getByTestId('dashboard-club-meta')).toHaveCount(0)

  await page.getByTestId('sidebar-club-details').click()
  const dialog = page.getByTestId('club-details-dialog')
  await dialog.locator('label', { has: page.getByTestId('club-type-culture') }).click()
  await page.fill('#club-address', 'STUK, Leuven')
  await page.fill('#club-contact-email', 'info@oldclub.be')
  await page.fill('#club-website', 'oldclub.be')
  await dialog.locator('label', { has: page.getByTestId('club-colour-orange') }).click()
  await dialog.getByTestId('club-details-save').click()
  await expect(dialog).toHaveCount(0)

  const meta = page.getByTestId('dashboard-club-meta')
  await expect(meta).toContainText('Culture')
  await expect(meta).toContainText('STUK, Leuven')
  await expect(meta.getByRole('link', { name: 'info@oldclub.be' })).toHaveAttribute('href', 'mailto:info@oldclub.be')
  await expect(meta.getByRole('link', { name: 'oldclub.be', exact: true })).toHaveAttribute('href', 'https://oldclub.be')
  await expect(page.getByTestId(`club-avatar-${club.id}`)).toHaveClass(/bg-club-3/)
})
