import { test, expect } from '@playwright/test'

// INC-88: an event, a task or a request is recognisable at once by its colour, icon and label.
test('event and task detail views say what they are, with the club and their own colour', async ({ page, request }) => {
  const password = 'Passw0rd123!'
  const email = `kind-${Date.now()}@example.com`
  await request.post('/api/auth/register', { data: { email, password } })
  const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
  const auth = { Authorization: `Bearer ${token}` }
  const club = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Kind Club' } })).json()

  const start = new Date()
  start.setUTCHours(start.getUTCHours() + 2, 0, 0, 0)
  const end = new Date(start.getTime() + 60 * 60 * 1000)
  const event = await (
    await request.post(`/api/clubs/${club.id}/events`, {
      headers: auth,
      data: { title: 'Build night', startTimeUtc: start.toISOString(), endTimeUtc: end.toISOString() },
    })
  ).json()
  await request.post(`/api/clubs/${club.id}/tasks`, { headers: auth, data: { title: 'Order servos' } })

  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await page.getByTestId(`enter-dashboard-${club.id}`).click()

  // Calendar: the event is a filled block in the event colour, with its time; its window says "Event · Kind Club".
  await page.getByTestId('sidebar-nav-calendar').click()
  const block = page.getByTestId(`calendar-event-${event.id}`)
  await expect(block).toHaveAttribute('data-kind', 'event')
  await expect(block).toContainText(/\d{1,2}[:.]\d{2}/)
  // Redesign: an event carries its colour on its left edge (and as a soft tint).
  const eventColour = await block.evaluate((el) => getComputedStyle(el).borderLeftColor)
  await block.click()
  const eventLabel = page.getByTestId('calendar-event-modal').getByTestId('item-kind-label')
  await expect(eventLabel).toHaveAttribute('data-kind', 'event')
  await expect(eventLabel).toContainText('Event')
  await expect(eventLabel).toContainText('Kind Club')
  const eventEdge = await page
    .getByTestId('calendar-event-modal')
    .locator(':scope > div')
    .evaluate((el) => getComputedStyle(el).borderTopColor)
  expect(eventEdge).toBe(eventColour)
  await page.getByTestId('calendar-modal-close-btn').click()

  // Task window: "Task · Kind Club" with a different colour edge.
  await page.getByTestId('sidebar-nav-tasks').click()
  await page.getByTestId('kanban-task-open').first().click()
  const taskLabel = page.getByTestId('task-details').getByTestId('item-kind-label')
  await expect(taskLabel).toHaveAttribute('data-kind', 'task')
  await expect(taskLabel).toContainText('Task')
  await expect(taskLabel).toContainText('Kind Club')
  const taskEdge = await page
    .getByTestId('task-details')
    .locator(':scope > div')
    .evaluate((el) => getComputedStyle(el).borderTopColor)
  expect(taskEdge).not.toBe(eventEdge)

  // After a theme change the task keeps the task colour, tuned for that theme (redesign).
  await page.keyboard.press('Escape')
  await page.getByTestId('user-menu-btn').click()
  await page.getByTestId('user-menu-theme').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('kanban-task-open').first().click()
  const lightTaskEdge = await page
    .getByTestId('task-details')
    .locator(':scope > div')
    .evaluate((el) => getComputedStyle(el).borderTopColor)
  const themeTaskColour = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--task-color)'
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  expect(lightTaskEdge).toBe(themeTaskColour)
})
