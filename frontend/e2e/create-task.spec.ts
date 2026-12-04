import { test, expect, type APIRequestContext, type Page } from '@playwright/test'

// INC-37: a Club Admin creates a task with a title and description; it starts in To Do.
test.describe('INC-37: Create a task', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  async function createClub(request: APIRequestContext, token: string, name: string) {
    const res = await request.post('/api/clubs', { headers: { Authorization: `Bearer ${token}` }, data: { name } })
    expect(res.status()).toBe(201)
    return (await res.json()) as { id: string; inviteCode: string }
  }

  async function openTaskBoard(page: Page, email: string, clubId: string) {
    await page.goto('/')
    await page.getByRole('button', { name: /Log in|Inloggen/ }).click()
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await page.getByTestId(`enter-dashboard-${clubId}`).click()
    await page.getByTestId('dashboard-tasks-btn').click()
    await expect(page.getByTestId('tasks-page-heading')).toBeVisible()
  }

  test('UI: admin creates a task that appears in To Do; a blank title is blocked (TC-37-01, TC-37-04)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'create-task-ui')
    const club = await createClub(request, admin.token, 'Create Task Club')

    await openTaskBoard(page, admin.email, club.id)
    await page.getByTestId('new-task-btn').click()
    await expect(page.getByTestId('new-task-modal')).toBeVisible()

    // Blank title: blocked, nothing created.
    await page.getByTestId('new-task-title-input').fill('   ')
    await page.getByTestId('new-task-submit-btn').click()
    await expect(page.getByTestId('new-task-error')).toBeVisible()

    // Valid task without assignee.
    await page.getByTestId('new-task-title-input').fill('Prepare weekly meeting')
    await page.getByTestId('new-task-description-input').fill('Set up room and materials')
    await page.getByTestId('new-task-submit-btn').click()

    await expect(page.getByTestId('new-task-modal')).toBeHidden()
    await expect(page.getByTestId('task-created-notice')).toContainText('Prepare weekly meeting')

    const todo = page.getByTestId('kanban-column-todo')
    await expect(todo.getByTestId('kanban-task-title')).toHaveText(['Prepare weekly meeting'])
    await expect(todo.getByTestId('kanban-task-description')).toHaveText('Set up room and materials')
    // Admins see the assignee as a picker (INC-38); no selection means Unassigned.
    await expect(todo.getByTestId('kanban-task-assignee-select')).toHaveValue('')
  })

  test('UI + API: a plain member cannot create tasks (TC-37-06)', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'create-task-admin')
    const member = await registerAndLogin(request, 'create-task-member')
    const club = await createClub(request, admin.token, 'Member Rights Club')

    const joinRes = await request.post('/api/clubs/join', {
      headers: { Authorization: `Bearer ${member.token}` },
      data: { code: club.inviteCode },
    })
    expect(joinRes.status()).toBe(200)

    // Direct API call is denied and creates nothing.
    const apiRes = await request.post(`/api/clubs/${club.id}/tasks`, {
      headers: { Authorization: `Bearer ${member.token}` },
      data: { title: 'Not allowed' },
    })
    expect(apiRes.status()).toBe(403)

    const listRes = await request.get(`/api/clubs/${club.id}/tasks`, { headers: { Authorization: `Bearer ${admin.token}` } })
    expect(await listRes.json()).toEqual([])

    // The UI does not offer the button.
    await openTaskBoard(page, member.email, club.id)
    await expect(page.getByTestId('kanban-board')).toBeVisible()
    await expect(page.getByTestId('new-task-btn')).toHaveCount(0)
  })

  test('API: tasks stay in their own club (TC-37-07)', async ({ request }) => {
    const adminA = await registerAndLogin(request, 'create-task-tenant-a')
    const adminB = await registerAndLogin(request, 'create-task-tenant-b')
    const clubA = await createClub(request, adminA.token, 'Tenant A Tasks')
    const clubB = await createClub(request, adminB.token, 'Tenant B Tasks')

    const crossRes = await request.post(`/api/clubs/${clubB.id}/tasks`, {
      headers: { Authorization: `Bearer ${adminA.token}` },
      data: { title: 'Cross-tenant task' },
    })
    expect(crossRes.status()).toBe(403)

    const ownRes = await request.post(`/api/clubs/${clubA.id}/tasks`, {
      headers: { Authorization: `Bearer ${adminA.token}` },
      data: { title: 'Own task' },
    })
    expect(ownRes.status()).toBe(201)

    const listB = await request.get(`/api/clubs/${clubB.id}/tasks`, { headers: { Authorization: `Bearer ${adminB.token}` } })
    expect(await listB.json()).toEqual([])
  })
})
