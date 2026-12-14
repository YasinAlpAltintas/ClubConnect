import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-36: a member drags a task card to another column; the move is saved and persists.
// INC-103: only the assignee and admins can move a task.
test.describe('INC-36: Drag and drop a task between columns', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  test('the assigned member drags a task To Do → Done and back to In Progress; it persists (TC-36-01..04)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'drag-admin')
    const member = await registerAndLogin(request, 'drag-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Drag Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Paint the banner', assigneeMemberId: member.memberId } })).json()

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()

    const column = (status: string) => page.getByTestId(`kanban-column-${status}`)
    const card = page.getByTestId(`kanban-task-${task.id}`)
    await expect(column('todo').getByTestId('kanban-task-title')).toHaveText('Paint the banner')

    // To Do → Done (skipping a column), then reopen: Done → In Progress.
    await card.dragTo(column('done'))
    await expect(column('done').getByTestId('kanban-task-title')).toHaveText('Paint the banner')
    await expect(column('todo').getByTestId('kanban-task-title')).toHaveCount(0)

    await card.dragTo(column('in_progress'))
    await expect(column('in_progress').getByTestId('kanban-task-title')).toHaveText('Paint the banner')

    // The dropdown follows the drag (same status update) and the move survives a reload.
    await expect(card.getByTestId('kanban-task-status-select')).toHaveValue('in_progress')
    await page.reload()
    await expect(page.getByTestId('kanban-column-in_progress').getByTestId('kanban-task-title')).toHaveText('Paint the banner')
  })

  test('a failed save shows an error and the card stays in its column (TC-36-05)', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'drag-fail-admin')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Drag Fail Club' } })).json()
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Fix the printer' } })).json()

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()

    // Make the status update fail on the server side.
    await page.route(`**/api/clubs/${club.id}/tasks/${task.id}/status`, (route) => route.fulfill({ status: 500, body: '' }))

    const column = (status: string) => page.getByTestId(`kanban-column-${status}`)
    await page.getByTestId(`kanban-task-${task.id}`).dragTo(column('done'))

    await expect(page.getByTestId('kanban-task-status-error')).toBeVisible()
    await expect(column('todo').getByTestId('kanban-task-title')).toHaveText('Fix the printer')
    await expect(column('done').getByTestId('kanban-task-title')).toHaveCount(0)
  })

  test("a member cannot move someone else's task or an unassigned task (INC-103)", async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'lock-admin')
    const member = await registerAndLogin(request, 'lock-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Lock Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    const create = async (title: string, assigneeMemberId?: string) =>
      (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title, assigneeMemberId } })).json()
    const adminsTask = await create('Admin task', admin.memberId)
    const openTask = await create('Nobody yet')
    const ownTask = await create('My task', member.memberId)

    // The API refuses the change for the member, and the status stays the same.
    const memberAuth = { Authorization: `Bearer ${member.token}` }
    for (const t of [adminsTask, openTask]) {
      const res = await request.put(`/api/clubs/${club.id}/tasks/${t.id}/status`, { headers: memberAuth, data: { status: 'done' } })
      expect(res.status()).toBe(403)
    }

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()

    const column = (status: string) => page.getByTestId(`kanban-column-${status}`)
    await expect(page.getByTestId('kanban-move-hint')).toBeVisible()
    for (const t of [adminsTask, openTask]) {
      const card = page.getByTestId(`kanban-task-${t.id}`)
      await expect(card).not.toHaveAttribute('draggable', 'true')
      await expect(card.getByTestId('kanban-task-status-select')).toHaveCount(0)
      await card.dragTo(column('done'))
      await expect(column('todo').getByTestId(`kanban-task-${t.id}`)).toBeVisible()
    }

    // Their own task still moves.
    await page.getByTestId(`kanban-task-${ownTask.id}`).getByTestId('kanban-task-status-select').selectOption('in_progress')
    await expect(column('in_progress').getByTestId(`kanban-task-${ownTask.id}`)).toBeVisible()
  })
})
