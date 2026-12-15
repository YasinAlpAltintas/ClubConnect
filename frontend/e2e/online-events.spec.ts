import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-108: an event is on site, online or both; online events get a Join button.
test.describe('INC-108: Online events', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext) {
    const email = `online-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
    return { email, token: token as string }
  }

  // The radio itself is visually hidden; people click its label, which looks like a segment.
  const chooseMode = (page: import('@playwright/test').Page, testId: string) =>
    page.locator('label', { has: page.getByTestId(testId) }).click()

  test('an admin plans an online event with a Teams link, and members see "Join in Teams"', async ({ page, request }) => {
    const admin = await registerAndLogin(request)
    const club = await (
      await request.post('/api/clubs', { headers: { Authorization: `Bearer ${admin.token}` }, data: { name: `Online Club ${Date.now() % 100000}` } })
    ).json()

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-calendar').click()

    await page.getByTestId('calendar-new-event-btn').click()
    await page.getByTestId('new-event-title-input').fill('Board call')
    await chooseMode(page, 'new-event-mode-online')
    await expect(page.getByTestId('new-event-mode-online')).toBeChecked()
    await expect(page.getByTestId('new-event-location-input')).toHaveCount(0)
    const teams = page.getByTestId('new-event-create-teams')
    await expect(teams).toHaveAttribute('href', /^https:\/\/teams\.microsoft\.com\/l\/meeting\/new\?subject=Board\+call&startTime=/)
    await expect(teams).toHaveAttribute('target', '_blank')

    await page.getByTestId('new-event-link-input').fill('https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc')
    await page.getByTestId('new-event-submit-btn').click()
    await expect(page.getByTestId('calendar-success-banner')).toBeVisible()

    const chip = page.locator('[data-testid^="calendar-event-"][data-kind="event"]', { hasText: 'Board call' })
    await expect(chip.getByTestId('event-online-icon')).toBeVisible()
    await chip.click()
    const join = page.getByTestId('calendar-modal-join')
    await expect(join).toHaveText(/Join in Teams/)
    await expect(join).toHaveAttribute('href', 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc')

    // Switching it to on site drops the link.
    await page.getByTestId('calendar-modal-edit-btn').click()
    await chooseMode(page, 'edit-event-mode-on_site')
    await page.getByTestId('edit-event-location-input').fill('Room 3')
    await page.getByTestId('edit-event-submit-btn').click()
    await expect(page.getByTestId('calendar-success-banner')).toBeVisible()
    // Wait until the calendar shows the saved version (no online mark any more).
    await expect(chip.getByTestId('event-online-icon')).toHaveCount(0)
    await chip.click()
    await expect(page.getByTestId('calendar-modal-location')).toHaveText('Room 3')
    await expect(page.getByTestId('calendar-modal-join')).toHaveCount(0)
  })
})
