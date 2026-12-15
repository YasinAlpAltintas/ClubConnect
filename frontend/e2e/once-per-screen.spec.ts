import { test, expect } from '@playwright/test'

// INC-65: every action and piece of information appears only once per screen.
test('one way back, one Members entry, subtitle and invite code once, active club once', async ({ page, request }) => {
  const password = 'Passw0rd123!'
  const email = `once-${Date.now()}@example.com`
  await request.post('/api/auth/register', { data: { email, password } })
  const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
  const auth = { Authorization: `Bearer ${token}` }
  const alpha = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Once Alpha' } })).json()
  await request.post('/api/clubs', { headers: auth, data: { name: 'Once Beta' } })

  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

  // Lobby (TC-65-02, 03): the active club is marked once, on its card; each invite code shows once.
  await expect(page.getByTestId('active-club-workspace')).toHaveCount(0)
  const alphaCard = page.getByTestId(`club-card-${alpha.id}`)
  await expect(alphaCard).toHaveAttribute('aria-current', 'true')
  await expect(alphaCard.getByText('Last opened', { exact: true })).toHaveCount(1)
  await expect(page.getByText('Active Club Workspace')).toHaveCount(0)
  await expect(page.getByText(`Invite Code: ${alpha.inviteCode}`)).toHaveCount(1)

  // Dashboard (TC-65-01): Members is reached from one place, the sidebar.
  await page.getByTestId(`enter-dashboard-${alpha.id}`).click()
  await expect(page.getByRole('button', { name: 'Members' })).toHaveCount(1)
  await expect(page.getByText(alpha.inviteCode, { exact: false })).toHaveCount(1)

  // Sub-pages: no in-page back link; the calendar subtitle once.
  for (const module of ['members', 'calendar', 'tasks', 'inventory']) {
    await page.getByTestId(`sidebar-nav-${module}`).click()
    await expect(page.getByRole('button', { name: /Back to/i })).toHaveCount(0)
  }
  await page.getByTestId('sidebar-nav-calendar').click()
  await expect(page.getByText('Click a day to plan an event. Click an item to open it.')).toHaveCount(1)
})
