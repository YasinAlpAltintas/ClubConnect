import { test, expect, type APIRequestContext } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

// INC-109: files on tasks and events, like in Linear.
test.describe('INC-109: Attachments', () => {
  const password = 'Passw0rd123!'
  const fixture = (name: string) => path.join(here, 'fixtures', name)

  async function registerAndLogin(request: APIRequestContext, name: string) {
    const email = `attach-${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
    return { email, token: token as string, auth: { Authorization: `Bearer ${token}` } }
  }

  test('a member adds an image and a PDF to a task, sees the preview, and only the uploader or an admin can remove them', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'admin')
    const club = await (await request.post('/api/clubs', { headers: admin.auth, data: { name: `Files Club ${Date.now() % 100000}` } })).json()
    const member = await registerAndLogin(request, 'member')
    await request.post('/api/clubs/join', { headers: member.auth, data: { code: club.inviteCode } })
    const task = await (await request.post(`/api/clubs/${club.id}/tasks`, { headers: admin.auth, data: { title: 'Print posters' } })).json()

    // The member adds two files through the task window.
    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-tasks').click()
    await page.getByTestId('kanban-task-open').first().click()

    const section = page.getByTestId('attachments-section')
    await expect(section.getByTestId('attachments-empty')).toBeVisible()
    await section.getByTestId('attachments-input').setInputFiles([fixture('poster.png'), fixture('quote.pdf')])
    await expect(section.getByTestId('attachment-item')).toHaveCount(2)
    await expect(section.getByTestId('attachment-thumbnail')).toBeVisible()
    await expect(section.getByTestId('attachment-thumbnail')).toHaveAttribute('src', /^blob:/)
    await expect(section.getByTestId('attachment-remove')).toHaveCount(2)

    // A file of a type that is not allowed is refused at once.
    await section.getByTestId('attachments-input').setInputFiles({ name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<script>alert(1)</script>') })
    await expect(section.getByTestId('attachments-errors')).toContainText('page.html: this type of file cannot be attached.')

    // Another member of the club sees the files but cannot remove them; an outsider gets nothing.
    const other = await registerAndLogin(request, 'other')
    await request.post('/api/clubs/join', { headers: other.auth, data: { code: club.inviteCode } })
    const list = await (await request.get(`/api/clubs/${club.id}/tasks/${task.id}/attachments`, { headers: other.auth })).json()
    expect(list).toHaveLength(2)
    expect((await request.delete(`/api/clubs/${club.id}/attachments/${list[0].id}`, { headers: other.auth })).status()).toBe(403)
    const outsider = await registerAndLogin(request, 'outsider')
    expect((await request.get(`/api/clubs/${club.id}/attachments/${list[0].id}`, { headers: outsider.auth })).status()).toBe(403)

    // The uploader removes one.
    await section.getByTestId('attachment-remove').last().click()
    await expect(section.getByTestId('attachment-item')).toHaveCount(1)
  })
})
