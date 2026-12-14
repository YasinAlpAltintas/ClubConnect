import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-39: a club member opens a task and reads its discussion.
// Adding comments is INC-40; its spec covers comments written in the UI.
test.describe('INC-39: Read comments on a task', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('UI: a plain member opens a task and sees its details and the empty discussion (TC-39-01, TC-39-02)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'read-comments-admin')
    const member = await registerAndLogin(request, 'read-comments-member')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Comments Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    await request.post(`/api/clubs/${club.id}/tasks`, {
      headers: auth,
      data: { title: 'Plan the demo', description: 'Pick a room and a date.' },
    })

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()

    await page.getByTestId('kanban-task-open').click()
    const dialog = page.getByRole('dialog', { name: 'Plan the demo' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTestId('task-details-description')).toHaveText('Pick a room and a date.')
    await expect(dialog.getByTestId('task-comments-empty')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('API: members read the discussion; other clubs get 403 and unknown tasks 404 (TC-39-04)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'read-comments-api-admin')
    const outsider = await registerAndLogin(request, 'read-comments-api-outsider')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Comments API Club' } })).json()
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Secret plan' } })).json()

    const own = await request.get(`/api/clubs/${club.id}/tasks/${task.id}/comments`, { headers: auth })
    expect(own.status()).toBe(200)
    expect(await own.json()).toEqual([])

    const cross = await request.get(`/api/clubs/${club.id}/tasks/${task.id}/comments`, {
      headers: { Authorization: `Bearer ${outsider.token}` },
    })
    expect(cross.status()).toBe(403)

    const unknown = await request.get(`/api/clubs/${club.id}/tasks/00000000-0000-0000-0000-000000000001/comments`, { headers: auth })
    expect(unknown.status()).toBe(404)
  })
})
