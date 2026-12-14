import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-90: a week view in the calendar.
test.describe('INC-90: Calendar week view', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('switch to Week, see events at their time and tasks due, add an event by clicking an hour, and keep the choice', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'week-admin')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Week Club' } })).json()
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14)
    const workshop = await (
      await request.post(`/api/clubs/${club.id}/events`, {
        headers: auth,
        data: { title: 'Workshop', startTimeUtc: start.toISOString(), endTimeUtc: new Date(start.getTime() + 2 * 3_600_000).toISOString() },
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

    await page.getByTestId('calendar-view-week').click()
    const column = page.getByTestId(`calendar-week-column-${day}`)
    const block = column.getByTestId(`calendar-event-${workshop.id}`)
    await expect(block).toContainText('Workshop')
    // Placed at 14:00 (six hours below 08:00) and two hours tall.
    const columnBox = (await column.boundingBox())!
    const blockBox = (await block.boundingBox())!
    expect(Math.round(blockBox.y - columnBox.y)).toBe(6 * 48)
    expect(Math.round(blockBox.height)).toBe(2 * 48)
    await expect(page.getByTestId(`calendar-week-tasks-${day}`).getByTestId(`calendar-task-${task.id}`)).toBeVisible()

    await page.getByTestId(`calendar-week-slot-${day}-18`).click()
    await expect(page.getByTestId('new-event-start-time-input')).toHaveValue(`${day}T18:00`)
    await page.getByTestId('new-event-title-input').fill('Evening talk')
    await page.getByTestId('new-event-submit-btn').click()
    await expect(column.getByText('Evening talk')).toBeVisible()

    await page.reload()
    await expect(page.getByTestId('calendar-view-week')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId(`calendar-week-column-${day}`).getByText('Evening talk')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('week-view.png'), fullPage: true })
  })
})
