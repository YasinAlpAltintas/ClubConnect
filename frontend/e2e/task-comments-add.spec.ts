import { test, expect, type APIRequestContext, type Page } from '@playwright/test'

// INC-40: club members add comments to a task; comments are saved with the logged-in author.
test.describe('INC-40: Add a comment to a task', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  async function openTask(page: Page, email: string, clubId: string) {
    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await page.getByTestId(`enter-dashboard-${clubId}`).click()
    await page.getByTestId('dashboard-tasks-btn').click()
    await page.getByTestId('kanban-task-open').click()
    await expect(page.getByTestId('task-details')).toBeVisible()
  }

  test('UI: a member comments, the admin sees it and replies; both stay after reload (TC-40-01, TC-40-02)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'add-comment-ui-admin')
    const member = await registerAndLogin(request, 'add-comment-ui-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Talk Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Book the hall' } })

    // The member writes the first comment.
    await openTask(page, member.email, club.id)
    await page.getByTestId('task-comment-input').fill('I can call the hall tomorrow.')
    await page.getByTestId('task-comment-submit').click()
    await expect(page.getByTestId('task-comment-body')).toHaveText(['I can call the hall tomorrow.'])
    await expect(page.getByTestId('task-comment-input')).toHaveValue('')

    // The admin sees it and replies.
    await page.getByTestId('task-details-close').click()
    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('dashboard-logout-btn').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Log in to your account|Inloggen op je account/)
    await openTask(page, admin.email, club.id)
    await expect(page.getByTestId('task-comment-body')).toHaveText(['I can call the hall tomorrow.'])
    await page.getByTestId('task-comment-input').fill('Great, thanks!')
    await page.getByTestId('task-comment-input').press('Control+Enter')
    await expect(page.getByTestId('task-comment-body')).toHaveText(['I can call the hall tomorrow.', 'Great, thanks!'])

    await page.reload()
    await page.getByTestId('kanban-task-open').click()
    await expect(page.getByTestId('task-comment-body')).toHaveText(['I can call the hall tomorrow.', 'Great, thanks!'])
    await expect(page.getByTestId('task-comment-author').first()).toContainText('add-comment-ui-member')
  })

  test('UI: a failed save keeps the text and shows no comment (TC-40-05)', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'add-comment-fail')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Fail Club' } })).json()
    await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Fix the printer' } })

    await openTask(page, admin.email, club.id)
    await page.route('**/tasks/*/comments', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 500, body: '' }) : route.continue(),
    )
    await page.getByTestId('task-comment-input').fill('Will this be saved?')
    await page.getByTestId('task-comment-submit').click()

    await expect(page.getByTestId('task-comment-error')).toBeVisible()
    await expect(page.getByTestId('task-comment-input')).toHaveValue('Will this be saved?')
    await expect(page.getByTestId('task-comment')).toHaveCount(0)
  })

  test('API: forged authors are ignored and other clubs cannot write (TC-40-04)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'add-comment-api-admin')
    const outsider = await registerAndLogin(request, 'add-comment-api-outsider')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'API Talk Club' } })).json()
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Plan' } })).json()
    const url = `/api/clubs/${club.id}/tasks/${task.id}/comments`

    const forged = await request.post(url, { headers: auth, data: { body: 'Mine', authorMemberId: outsider.memberId } })
    expect(forged.status()).toBe(201)
    expect((await forged.json()).authorMemberId).toBe(admin.memberId)

    const cross = await request.post(url, { headers: { Authorization: `Bearer ${outsider.token}` }, data: { body: 'Let me in' } })
    expect(cross.status()).toBe(403)

    const blank = await request.post(url, { headers: auth, data: { body: '   ' } })
    expect(blank.status()).toBe(400)

    const comments = await (await request.get(url, { headers: auth })).json()
    expect(comments.map((c: { body: string }) => c.body)).toEqual(['Mine'])
  })
})
