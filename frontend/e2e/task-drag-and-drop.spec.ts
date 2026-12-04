import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-36: any club member drags a task card to another column; the move is saved and persists.
test.describe('INC-36: Drag and drop a task between columns', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('a plain member drags a task To Do → Done and back to In Progress; it persists (TC-36-01..04)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'drag-admin')
    const member = await registerAndLogin(request, 'drag-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Drag Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Paint the banner' } })).json()

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('dashboard-tasks-btn').click()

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
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('dashboard-tasks-btn').click()

    // Make the status update fail on the server side.
    await page.route(`**/api/clubs/${club.id}/tasks/${task.id}/status`, (route) => route.fulfill({ status: 500, body: '' }))

    const column = (status: string) => page.getByTestId(`kanban-column-${status}`)
    await page.getByTestId(`kanban-task-${task.id}`).dragTo(column('done'))

    await expect(page.getByTestId('kanban-task-status-error')).toBeVisible()
    await expect(column('todo').getByTestId('kanban-task-title')).toHaveText('Fix the printer')
    await expect(column('done').getByTestId('kanban-task-title')).toHaveCount(0)
  })
})
