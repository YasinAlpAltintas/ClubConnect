import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-91: the calendar shows which tasks belong to which event.
test.describe('INC-91: Tasks and their event in the calendar', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('an event shows done of total, linked tasks show the event icon, and pointing highlights both ways', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'evtask-admin')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Linked Club' } })).json()

    const now = new Date()
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0)
    const event = await (
      await request.post(`/api/clubs/${club.id}/events`, {
        headers: auth,
        data: { title: 'Demo Day', startTimeUtc: start.toISOString(), endTimeUtc: new Date(start.getTime() + 3_600_000).toISOString() },
      })
    ).json()
    const create = async (title: string, eventId?: string) =>
      (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title, dueDate: day, eventId } })).json()
    const posters = await create('Posters', event.id)
    const jury = await create('Jury', event.id)
    const plain = await create('Clean up')
    await request.put(`/api/clubs/${club.id}/tasks/${jury.id}/status`, { headers: auth, data: { status: 'done' } })

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-calendar').click()

    await expect(page.getByTestId(`calendar-event-progress-${event.id}`)).toHaveText('1/2')
    const postersItem = page.getByTestId(`calendar-task-${posters.id}`)
    await expect(postersItem.getByTestId('calendar-task-event-icon')).toHaveAttribute('title', 'For event: Demo Day')
    await expect(page.getByTestId(`calendar-task-${plain.id}`).getByTestId('calendar-task-event-icon')).toHaveCount(0)

    await page.getByTestId(`calendar-event-${event.id}`).hover()
    await expect(postersItem).toHaveAttribute('data-highlighted', 'true')
    await expect(page.getByTestId(`calendar-task-${plain.id}`)).not.toHaveAttribute('data-highlighted', 'true')

    await postersItem.hover()
    await expect(page.getByTestId(`calendar-event-${event.id}`)).toHaveAttribute('data-highlighted', 'true')

    await expect(page.getByTestId('calendar-legend')).toContainText('Tasks done of total for an event')
  })
})
