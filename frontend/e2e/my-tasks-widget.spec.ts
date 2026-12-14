import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-20: the club dashboard shows a "My tasks" widget with my open tasks of this club.
test.describe('INC-20: My tasks widget', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  test('a member sees only their open tasks of this club, opens one and goes to the board (TC-20-01..04)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'widget-admin')
    const member = await registerAndLogin(request, 'widget-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Widget Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })

    const create = async (title: string, assigneeMemberId?: string) =>
      (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title, assigneeMemberId } })).json()
    const todo = await create('Print the posters', member.memberId)
    const doing = await create('Order the servos', member.memberId)
    const done = await create('Book the hall', member.memberId)
    await create('Admin only job', admin.memberId)
    await create('Nobody yet')
    const memberAuth = { Authorization: `Bearer ${member.token}` }
    await request.put(`/api/clubs/${club.id}/tasks/${doing.id}/status`, { headers: memberAuth, data: { status: 'in_progress' } })
    await request.put(`/api/clubs/${club.id}/tasks/${done.id}/status`, { headers: memberAuth, data: { status: 'done' } })

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    const widget = page.getByTestId('my-tasks-widget')
    await expect(widget.getByTestId('my-tasks-item')).toHaveCount(2)
    await expect(widget.getByTestId('my-tasks-item').nth(0)).toContainText('Order the servos')
    await expect(widget.getByTestId('my-tasks-item').nth(1)).toContainText('Print the posters')

    // Opening a task shows the same task window as on the board.
    await widget.getByRole('button', { name: /Print the posters/ }).click()
    await expect(page.getByRole('dialog', { name: 'Print the posters' })).toBeVisible()
    await page.keyboard.press('Escape')

    await widget.getByTestId('my-tasks-open-board').click()
    await expect(page.getByTestId(`kanban-task-${todo.id}`)).toBeVisible()
  })

  test('a member without open tasks sees the empty state (TC-20-05)', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'widget-empty')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Empty Widget Club' } })).json()
    await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Not mine' } })

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    await expect(page.getByTestId('my-tasks-empty')).toBeVisible()
  })
})
