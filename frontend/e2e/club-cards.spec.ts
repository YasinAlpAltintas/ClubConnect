import { test, expect } from '@playwright/test'

// INC-69: larger and clearer club cards in My Clubs.
test('club cards: two per row, full name, whole card opens the club, keyboard works', async ({ page, request }) => {
  const password = 'Passw0rd123!'
  const email = `cards-${Date.now()}@example.com`
  await request.post('/api/auth/register', { data: { email, password } })
  const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
  const auth = { Authorization: `Bearer ${token}` }
  const longName = 'Leuven Association for Autonomous Underwater Robotics and Marine Research'
  const a = await (
    await request.post('/api/clubs', { headers: auth, data: { name: longName, description: 'Rovers under water.' } })
  ).json()
  const b = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Chess Club Gent' } })).json()
  const c = await (await request.post('/api/clubs', { headers: auth, data: { name: 'Debate Society' } })).json()

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

  // At most two per row on desktop. The lobby can still shift (e.g. the name prompt appears after /me),
  // so read all three card tops in one go and retry until the layout has settled.
  // offsetTop ignores the hover lift: after the login click the pointer can rest on a card (INC-107).
  const ids = [a, b, c].map((club) => `club-card-${club.id}`)
  await expect(page.getByTestId(ids[2])).toBeVisible()
  await page.mouse.move(0, 0)
  await expect
    .poll(() =>
      page.evaluate(
        (testIds) =>
          new Set(
            testIds.map((id) => (document.querySelector(`[data-testid="${id}"]`) as HTMLElement).offsetTop),
          ).size,
        ids,
      ),
    )
    .toBe(2)

  // Avatar, the full name (not cut off), role, description; no Enter Dashboard button.
  const cardA = page.getByTestId(`club-card-${a.id}`)
  await expect(cardA.getByTestId(`club-avatar-${a.id}`)).toHaveText('LA')
  const nameButton = cardA.getByTestId(`enter-dashboard-${a.id}`)
  await expect(nameButton).toHaveText(longName)
  const fits = await nameButton.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  expect(fits).toBe(true)
  await expect(cardA).toContainText('Club Admin')
  await expect(cardA).toContainText('Rovers under water.')
  await expect(page.getByText(/Enter Dashboard/)).toHaveCount(0)

  // Clicking anywhere on the card (here: the description) opens the club.
  const description = await cardA.getByText('Rovers under water.').boundingBox()
  await page.mouse.click(description!.x + 10, description!.y + description!.height / 2)
  await expect(page.getByTestId('dashboard-club-name')).toHaveText(longName)

  // Keyboard: focus the card and press Enter.
  await page.getByTestId('back-to-lobby-btn').click()
  await page.getByTestId(`enter-dashboard-${b.id}`).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('dashboard-club-name')).toHaveText('Chess Club Gent')

  // One per row on a phone.
  await page.getByTestId('back-to-lobby-btn').click()
  await page.setViewportSize({ width: 400, height: 900 })
  const phone = await Promise.all([a, b].map((club) => page.getByTestId(`club-card-${club.id}`).boundingBox()))
  expect(Math.round(phone[0]!.y)).not.toBe(Math.round(phone[1]!.y))
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(scrollWidth).toBeLessThanOrEqual(400)
})
