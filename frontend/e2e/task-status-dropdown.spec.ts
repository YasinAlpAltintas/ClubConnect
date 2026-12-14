import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-35: a member changes a task's status with a dropdown; the card moves and the change persists.
// INC-103: only the assignee and admins can change it.
test.describe('INC-35: Change task status with a dropdown', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  test('UI: the assigned member moves a task To Do → In Progress → Done and reopens it; it persists (TC-35-01..04, TC-35-06)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'status-ui-admin')
    const member = await registerAndLogin(request, 'status-ui-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Status UI Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    expect((await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Print the track', assigneeMemberId: member.memberId } })).status()).toBe(201)

    await page.goto('/')
    await page.getByRole('button', { name: /Log in|Inloggen/ }).click()
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()

    const column = (status: string) => page.getByTestId(`kanban-column-${status}`)
    await expect(column('todo').getByTestId('kanban-task-title')).toHaveText('Print the track')

    // To Do → In Progress → Done → back to In Progress (reopen) → To Do.
    for (const status of ['in_progress', 'done', 'in_progress', 'todo']) {
      await page.getByTestId('kanban-task-status-select').selectOption(status)
      await expect(column(status).getByTestId('kanban-task-title')).toHaveText('Print the track')
    }

    await page.getByTestId('kanban-task-status-select').selectOption('done')
    await expect(column('done').getByTestId('kanban-task-title')).toHaveText('Print the track')
    await page.reload()
    await expect(page.getByTestId('kanban-column-done').getByTestId('kanban-task-title')).toHaveText('Print the track')
    await expect(page.getByTestId('kanban-task-status-select')).toHaveValue('done')
  })

  test('API: other clubs cannot change the status, and unknown values are refused (TC-35-07)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'status-api-admin')
    const outsider = await registerAndLogin(request, 'status-api-outsider')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Status API Club' } })).json()
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Secret plan' } })).json()

    const crossRes = await request.put(`/api/clubs/${club.id}/tasks/${task.id}/status`, {
      headers: { Authorization: `Bearer ${outsider.token}` },
      data: { status: 'done' },
    })
    expect(crossRes.status()).toBe(403)
    expect(await crossRes.text()).not.toContain('Secret plan')

    const invalidRes = await request.put(`/api/clubs/${club.id}/tasks/${task.id}/status`, { headers: auth, data: { status: 'archived' } })
    expect(invalidRes.status()).toBe(400)

    const tasks = await (await request.get(`/api/clubs/${club.id}/tasks`, { headers: auth })).json()
    expect(tasks[0].status).toBe('todo')
  })
})
