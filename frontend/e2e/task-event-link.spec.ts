import { test, expect, type APIRequestContext, type Page } from '@playwright/test'

// INC-75: link a task to an event, so the event shows what still needs to be done.
test.describe('INC-75: Link a task to an event', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  async function createEvent(request: APIRequestContext, token: string, clubId: string, title: string, daysAhead: number) {
    const start = new Date(Date.now() + daysAhead * 86_400_000)
    start.setHours(14, 0, 0, 0)
    const end = new Date(start.getTime() + 2 * 3_600_000)
    const res = await request.post(`/api/clubs/${clubId}/events`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { title, startTimeUtc: start.toISOString(), endTimeUtc: end.toISOString() },
    })
    expect(res.status()).toBe(201)
    return { ...(await res.json()), localDay: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}` }
  }

  async function loginToBoard(page: Page, email: string, clubId: string) {
    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${clubId}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()
  }

  test('UI: a task linked to an event shows on both sides; tasks are added from the event and unlinked by editing', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'link-admin')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Event Prep Club' } })).json()
    const demoDay = await createEvent(request, admin.token, club.id, 'Demo Day', 5)

    await loginToBoard(page, admin.email, club.id)

    // Create a task for the event: the due date follows the event's day.
    await page.getByTestId('new-task-btn').click()
    await page.getByTestId('new-task-title-input').fill('Print posters')
    await page.getByTestId('new-task-event-select').selectOption(demoDay.id)
    await expect(page.getByTestId('new-task-due-date-input')).toHaveValue(demoDay.localDay)
    await page.getByTestId('new-task-submit-btn').click()
    await expect(page.getByTestId('new-task-modal')).toBeHidden()

    const card = page.getByTestId('kanban-column-todo').locator('li[data-testid^="kanban-task-"]')
    await expect(card.getByTestId('task-due-date')).toBeVisible()
    await expect(card.getByTestId('task-event-link')).toHaveText('Demo Day')

    // Clicking the event opens it in the calendar, with the task listed.
    await card.getByTestId('task-event-link').click()
    const eventModal = page.getByTestId('calendar-event-modal')
    await expect(eventModal.getByTestId('calendar-modal-title')).toHaveText('Demo Day')
    await expect(eventModal.getByTestId('event-task-item')).toHaveCount(1)
    await expect(eventModal.getByTestId('event-task-item')).toContainText('Print posters')
    await expect(eventModal.getByTestId('event-task-item')).toContainText('To Do')

    // Add a second task from the event; the event opens again with both.
    await eventModal.getByTestId('event-add-task-btn').click()
    await expect(page.getByTestId('new-task-event-select')).toHaveValue(demoDay.id)
    await page.getByTestId('new-task-title-input').fill('Book the hall')
    await page.getByTestId('new-task-submit-btn').click()
    await expect(page.getByTestId('calendar-event-modal').getByTestId('event-task-item')).toHaveCount(2)

    // Open a task from the event and edit it: removing the event keeps the task.
    await page.getByTestId('calendar-event-modal').getByTestId('event-task-item').filter({ hasText: 'Book the hall' }).click()
    await page.getByTestId('task-details-edit').click()
    await page.getByTestId('new-task-event-select').selectOption('')
    await page.getByTestId('new-task-title-input').fill('Book the big hall')
    await page.getByTestId('new-task-submit-btn').click()
    await expect(page.getByTestId('edit-task-modal')).toBeHidden()

    await page.getByTestId('sidebar-nav-tasks').click()
    const edited = page.getByTestId('kanban-column-todo').locator('li').filter({ hasText: 'Book the big hall' })
    await expect(edited).toBeVisible()
    await expect(edited.getByTestId('task-event-link')).toHaveCount(0)

    await page.reload()
    await expect(page.getByTestId('kanban-column-todo').locator('li').filter({ hasText: 'Print posters' }).getByTestId('task-event-link')).toHaveText('Demo Day')
  })

  test('API: an event of another club is refused, and members cannot edit tasks', async ({ request }) => {
    const admin = await registerAndLogin(request, 'link-api-admin')
    const member = await registerAndLogin(request, 'link-api-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Link API Club' } })).json()
    const other = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Other Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    const foreign = await createEvent(request, admin.token, other.id, 'Other party', 3)

    const refused = await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Sneaky', eventId: foreign.id } })
    expect(refused.status()).toBe(400)
    expect((await refused.json()).detail).toBe('The selected event does not belong to this club.')

    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Fine', dueDate: '2026-12-24' } })).json()
    expect(task.dueDate).toBe('2026-12-24')

    const byMember = await request.put(`/api/clubs/${club.id}/tasks/${task.id}`, {
      headers: { Authorization: `Bearer ${member.token}` },
      data: { title: 'Mine', dueDate: null, eventId: null },
    })
    expect(byMember.status()).toBe(403)
  })
})
