import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-38: a Club Admin assigns, reassigns or clears the assignee of an existing task.
test.describe('INC-38: Assign an existing task', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, token: token as string, memberId: memberId as string }
  }

  test('UI: admin assigns a member, the choice stays after reload, and can be cleared (TC-38-01, TC-38-04, TC-38-07)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'assign-ui-admin')
    const member = await registerAndLogin(request, 'assign-ui-member')
    const auth = { Authorization: `Bearer ${admin.token}` }

    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Assign UI Club' } })).json()
    const joinRes = await request.post('/api/clubs/join', {
      headers: { Authorization: `Bearer ${member.token}` },
      data: { code: club.inviteCode },
    })
    expect(joinRes.status()).toBe(200)
    const taskRes = await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Order servos' } })
    expect(taskRes.status()).toBe(201)

    await page.goto('/')
    await page.getByRole('button', { name: /Log in|Inloggen/ }).click()
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()

    await expect(page.getByTestId('kanban-task-assignee')).toHaveText('Unassigned')
    // Open the picker and tick the member (INC-89 checklist).
    await page.getByTestId('kanban-task-assignee-edit').click()
    const option = page.getByTestId(`kanban-task-assignee-option-${member.memberId}`)
    await option.check()
    await expect(option).toBeChecked()
    await expect(option).toBeEnabled()

    await page.reload()
    await expect(page.getByTestId('kanban-task-assignee')).toHaveText(member.email)

    await page.getByTestId('kanban-task-assignee-edit').click()
    await page.getByTestId(`kanban-task-assignee-option-${member.memberId}`).uncheck()
    await expect(page.getByTestId('kanban-task-assignee')).toHaveText('Unassigned')
    await page.reload()
    await expect(page.getByTestId('kanban-task-assignee')).toHaveText('Unassigned')
  })

  test('API: members and other clubs cannot change assignments (TC-38-05, TC-38-06)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'assign-api-admin')
    const member = await registerAndLogin(request, 'assign-api-member')
    const outsider = await registerAndLogin(request, 'assign-api-outsider')
    const auth = { Authorization: `Bearer ${admin.token}` }

    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Assign API Club' } })).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    const task = await (
      await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Book the hall', assigneeMemberId: member.memberId } })
    ).json()

    // A plain member may not change it.
    const memberRes = await request.put(`/api/clubs/${club.id}/tasks/${task.id}/assignee`, {
      headers: { Authorization: `Bearer ${member.token}` },
      data: { assigneeMemberId: null },
    })
    expect(memberRes.status()).toBe(403)

    // Someone outside the club cannot be assigned.
    const outsiderRes = await request.put(`/api/clubs/${club.id}/tasks/${task.id}/assignee`, {
      headers: auth,
      data: { assigneeMemberId: outsider.memberId },
    })
    expect(outsiderRes.status()).toBe(400)

    // The original assignee is unchanged.
    const tasks = await (await request.get(`/api/clubs/${club.id}/tasks`, { headers: auth })).json()
    expect(tasks[0].assigneeMemberId).toBe(member.memberId)
  })
})
