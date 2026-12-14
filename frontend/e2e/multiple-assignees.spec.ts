import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-89: a task can have up to 5 assignees, and members see at once which tasks are theirs.
test.describe('INC-89: Multiple assignees', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, name: string) {
    const email = `multi-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password, displayName: name } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token, memberId } = await loginRes.json()
    return { email, name, token: token as string, memberId: memberId as string }
  }

  /** An admin, six members in one club, and someone in another club. */
  async function setupClub(request: APIRequestContext) {
    const admin = await registerAndLogin(request, 'Ada Admin')
    const auth = { Authorization: `Bearer ${admin.token}` }
    const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Shared Work Club' } })).json()
    const members = []
    for (const name of ['Bo One', 'Cas Two', 'Dee Three', 'Eva Four', 'Fin Five', 'Gus Six']) {
      const m = await registerAndLogin(request, name)
      await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${m.token}` }, data: { code: club.inviteCode } })
      members.push(m)
    }
    return { admin, auth, club, members }
  }

  async function login(page: import('@playwright/test').Page, email: string) {
    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
  }

  test('UI: an admin assigns 5 members, a 6th is refused, and the card stacks the avatars', async ({ page, request }) => {
    const { admin, club, members } = await setupClub(request)

    await login(page, admin.email)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()
    await page.getByTestId('new-task-btn').click()
    await page.getByTestId('new-task-title-input').fill('Run the open day')
    for (const m of members.slice(0, 5)) {
      await page.getByTestId(`new-task-assignee-option-${m.memberId}`).check()
    }
    // The 6th box cannot be ticked, and the reason is shown.
    await expect(page.getByTestId(`new-task-assignee-option-${members[5].memberId}`)).toBeDisabled()
    await expect(page.getByTestId('new-task-assignee-limit')).toHaveText('A task can have at most 5 assignees.')
    await page.getByTestId('new-task-submit-btn').click()
    await expect(page.getByTestId('new-task-modal')).toBeHidden()

    const card = page.getByTestId('kanban-column-todo').locator('li[data-testid^="kanban-task-"]')
    await expect(card.getByTestId('assignee-avatar')).toHaveCount(3)
    await expect(card.getByTestId('assignee-avatars-more')).toHaveText('+2')
    await expect(card.getByTestId('kanban-task-assignee')).toHaveText('5 people')

    // Hovering shows every name.
    await card.getByTestId('assignee-avatars').hover()
    await expect(card.getByTestId('assignee-names')).toBeVisible()
    for (const m of members.slice(0, 5)) {
      await expect(card.getByTestId('assignee-names')).toContainText(m.name)
    }
  })

  test('UI: a member sees a shared task as theirs on the board and in My tasks', async ({ page, request }) => {
    const { auth, club, members } = await setupClub(request)
    const [me, other] = members
    const shared = await (
      await request.post(`/api/clubs/${club.id}/tasks`, {
        headers: auth,
        data: { title: 'Paint the banner', assigneeMemberIds: [other.memberId, me.memberId] },
      })
    ).json()
    const notMine = await (
      await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Count the chairs', assigneeMemberIds: [other.memberId] } })
    ).json()

    await login(page, me.email)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    const widget = page.getByTestId('my-tasks-widget')
    await expect(widget.getByTestId('my-tasks-item')).toHaveCount(1)
    await expect(widget.getByTestId('my-tasks-item')).toContainText('Paint the banner')
    await expect(widget.getByTestId('my-tasks-shared')).toHaveText('Shared with 1 other')

    await widget.getByTestId('my-tasks-open-board').click()
    const mine = page.getByTestId(`kanban-task-${shared.id}`)
    await expect(mine).toHaveAttribute('data-mine', 'true')
    await expect(mine.getByTestId('assignee-you')).toHaveText('You')
    await expect(mine.getByTestId('assignee-avatar').first()).toHaveAttribute('data-mine', 'true')
    // An accent edge: the card has a visible left border.
    expect(await mine.evaluate((el) => parseFloat(getComputedStyle(el).borderLeftWidth))).toBeGreaterThan(2)
    await expect(page.getByTestId(`kanban-task-${notMine.id}`)).not.toHaveAttribute('data-mine', 'true')

    // As one of the assignees I may move it.
    await expect(mine.getByTestId('kanban-task-status-select')).toBeVisible()

    await page.getByTestId('kanban-filter-mine').click()
    await expect(page.getByTestId(`kanban-task-${shared.id}`)).toBeVisible()
    await expect(page.getByTestId(`kanban-task-${notMine.id}`)).toHaveCount(0)
  })

  test('API: more than 5 or a member of another club is refused; leaving the club removes the assignment', async ({ request }) => {
    const { auth, club, members } = await setupClub(request)
    const outsider = await registerAndLogin(request, 'Out Sider')

    const six = await request.post(`/api/clubs/${club.id}/tasks`, {
      headers: auth,
      data: { title: 'Too many', assigneeMemberIds: members.map((m) => m.memberId) },
    })
    expect(six.status()).toBe(400)
    expect((await six.json()).detail).toBe('A task can have at most 5 assignees.')

    const task = await (
      await request.post(`/api/clubs/${club.id}/tasks`, {
        headers: auth,
        data: { title: 'Shared', assigneeMemberIds: [members[0].memberId, members[1].memberId] },
      })
    ).json()
    expect(task.assignees.map((a: { displayName: string }) => a.displayName)).toEqual(['Bo One', 'Cas Two'])

    const foreign = await request.put(`/api/clubs/${club.id}/tasks/${task.id}/assignee`, {
      headers: auth,
      data: { assigneeMemberIds: [members[0].memberId, outsider.memberId] },
    })
    expect(foreign.status()).toBe(400)

    expect((await request.delete(`/api/clubs/${club.id}/members/${members[0].memberId}`, { headers: auth })).ok()).toBe(true)
    const tasks = await (await request.get(`/api/clubs/${club.id}/tasks`, { headers: auth })).json()
    const after = tasks.find((t: { id: string }) => t.id === task.id)
    expect(after.assignees.map((a: { displayName: string }) => a.displayName)).toEqual(['Cas Two'])
  })
})
