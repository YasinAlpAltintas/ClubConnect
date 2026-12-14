import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-21: the club dashboard shows the next 3 events of this club.
test.describe('INC-21: Next events widget', () => {
  const password = 'Passw0rd123!'
  const DAY = 24 * 60 * 60 * 1000

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('shows the next 3 events soonest first with attendance, and opens the calendar at that month (TC-21-01..03)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'events-widget')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Events Widget Club' } })).json()

    const create = async (title: string, inDays: number, location?: string) => {
      const start = new Date(Date.now() + inDays * DAY)
      const res = await request.post(`/api/clubs/${club.id}/events`, {
        headers: auth,
        data: { title, location, startTimeUtc: start.toISOString(), endTimeUtc: new Date(start.getTime() + 2 * 3600000).toISOString() },
      })
      expect(res.status()).toBe(201)
      return res.json()
    }
    await create('Past meetup', -3)
    await create('Far away gala', 70)
    const demo = await create('Demo Day', 45, 'Aula')
    await create('Workshop', 2, 'Makerspace')
    await create('Board meeting', 10)
    await request.post(`/api/clubs/${club.id}/events/${demo.id}/rsvp`, { headers: auth, data: { isAttending: true } })

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    const widget = page.getByTestId('next-events-widget')
    await expect(widget.getByTestId('next-events-title')).toHaveText(['Workshop', 'Board meeting', 'Demo Day'])
    await expect(widget.getByTestId('next-events-item').nth(2).getByTestId('next-events-attending')).toBeVisible()
    await expect(widget.getByTestId('next-events-item').nth(0).getByTestId('next-events-location')).toContainText('Makerspace')

    // Demo Day is about 45 days away: the calendar opens at that month, with the event in it.
    const demoMonth = new Date(demo.startTimeUtc).toLocaleString('en-US', { month: 'long' })
    await widget.getByRole('button', { name: /Demo Day/ }).click()
    await expect(page.getByTestId('calendar-month-heading')).toContainText(new RegExp(demoMonth, 'i'))
    await expect(page.getByText('Demo Day').first()).toBeVisible()
  })

  test('shows the empty state when no events are coming (TC-21-04)', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'events-widget-empty')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Quiet Club' } })).json()

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    await expect(page.getByTestId('next-events-empty')).toBeVisible()
  })
})
