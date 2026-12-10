import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-76: open tasks with a due date appear in the calendar next to the events.
test.describe('INC-76: Task due dates in the calendar', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  const today = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  test('a member sees their club\'s open tasks on the due day, opens one, and can hide them for good', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'caltask-admin')
    const member = await registerAndLogin(request, 'caltask-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Deadline Club' } })).json()
    const other = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Other Deadline Club' } })).json()
    for (const c of [club, other]) {
      await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: c.inviteCode } })
    }
    const due = today()
    const create = async (clubId: string, title: string, extra: object = {}) =>
      (await request.post(`/api/clubs/${clubId}/tasks`, { headers: auth, data: { title, dueDate: due, ...extra } })).json()
    const mine = await create(club.id, 'Print posters', { assigneeMemberIds: [member.memberId] })
    const theirs = await create(club.id, 'Book the hall')
    const done = await create(club.id, 'Already done')
    await request.put(`/api/clubs/${club.id}/tasks/${done.id}/status`, { headers: auth, data: { status: 'done' } })
    const otherClubTask = await create(other.id, 'Other club deadline')

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-calendar').click()

    const day = page.getByTestId(`calendar-day-${due}`)
    await expect(day.getByTestId(`calendar-task-${mine.id}`)).toContainText('Print posters')
    await expect(day.getByTestId(`calendar-task-${mine.id}`).getByTestId('calendar-task-you')).toHaveText('You')
    await expect(day.getByTestId(`calendar-task-${theirs.id}`)).toHaveAttribute('data-kind', 'task')
    await expect(page.getByTestId(`calendar-task-${done.id}`)).toHaveCount(0)
    await expect(page.getByTestId(`calendar-task-${otherClubTask.id}`)).toHaveCount(0)

    // Clicking a task opens it.
    await day.getByTestId(`calendar-task-${mine.id}`).click()
    await expect(page.getByRole('dialog', { name: 'Print posters' })).toBeVisible()
    await page.keyboard.press('Escape')

    // Hide tasks; the choice survives a reload.
    await page.getByRole('switch', { name: 'Show tasks' }).click()
    await expect(page.getByTestId(`calendar-task-${mine.id}`)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('switch', { name: 'Show tasks' })).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId(`calendar-task-${mine.id}`)).toHaveCount(0)
  })
})
