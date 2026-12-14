import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-85: show or hide events and tasks in the calendar.
test.describe('INC-85: Calendar filters', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('events and tasks hide right away, the choice survives a reload, and "Show all" brings everything back', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'filters-admin')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Filter Club' } })).json()
    const now = new Date()
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10)
    const event = await (
      await request.post(`/api/clubs/${club.id}/events`, {
        headers: auth,
        data: { title: 'Workshop', startTimeUtc: start.toISOString(), endTimeUtc: new Date(start.getTime() + 3_600_000).toISOString() },
      })
    ).json()
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Posters', dueDate: day } })).json()

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-calendar').click()

    const eventItem = page.getByTestId(`calendar-event-${event.id}`)
    const taskItem = page.getByTestId(`calendar-task-${task.id}`)
    await expect(eventItem).toBeVisible()
    await expect(taskItem).toBeVisible()

    await page.getByRole('checkbox', { name: 'Events' }).uncheck()
    await expect(eventItem).toHaveCount(0)
    await expect(taskItem).toBeVisible()

    await page.reload()
    await expect(page.getByRole('checkbox', { name: 'Events' })).not.toBeChecked()
    await expect(page.getByTestId(`calendar-event-${event.id}`)).toHaveCount(0)

    await page.getByRole('checkbox', { name: 'Tasks' }).uncheck()
    await expect(page.getByTestId('calendar-all-hidden')).toContainText('Everything is hidden.')
    await page.getByTestId('calendar-show-all').click()
    await expect(page.getByTestId(`calendar-event-${event.id}`)).toBeVisible()
    await expect(page.getByTestId(`calendar-task-${task.id}`)).toBeVisible()
  })
})
