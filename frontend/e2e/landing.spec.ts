import { test, expect } from '@playwright/test'

// INC-49: a public landing page for visitors, before the login page.
test.describe('INC-49: Landing page', () => {
  const password = 'Passw0rd123!'

  test('visitor sees the landing page; hero fits a laptop screen; Get started and Log in work (TC-49-01, TC-49-02)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')

    await expect(page.getByTestId('landing-title')).toHaveText(/Run your club in one place\.|Beheer je club op één plek\./)
    for (const id of ['landing-title', 'landing-get-started', 'landing-login']) {
      await expect(page.getByTestId(id)).toBeInViewport()
    }

    await page.getByTestId('landing-get-started').click()
    await expect(page).toHaveURL(/#register$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Create your account|Maak je account aan/)

    await page.goBack()
    await expect(page.getByTestId('landing-title')).toBeVisible()

    await page.getByTestId('landing-login').click()
    await expect(page).toHaveURL(/#login$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Log in to your account|Inloggen op je account/)
  })

  test('logged-in member goes straight to the Lobby (TC-49-01)', async ({ page, request }) => {
    const email = `landing-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })

    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await expect(page.getByTestId('landing-title')).toHaveCount(0)
  })

  test('shows real app previews, three steps and the footer; works in Dutch at 400px without sideways scroll (TC-49-03, TC-49-04)', async ({
    page,
  }) => {
    await page.goto('/')

    await expect(page.getByTestId('landing-preview-tasks').getByTestId('kanban-board')).toBeVisible()
    await expect(page.getByTestId('landing-preview-calendar')).toBeVisible()
    await expect(page.getByTestId('landing-preview-members')).toBeVisible()
    await expect(page.getByTestId('landing-steps').getByRole('listitem')).toHaveCount(3)
    await expect(page.getByTestId('landing-footer')).toContainText('ClubConnect')

    await page.setViewportSize({ width: 400, height: 800 })
    const toggle = page.getByTestId('language-toggle')
    const title = page.getByTestId('landing-title')
    if (!/Beheer/.test((await title.textContent()) ?? '')) {
      await toggle.click()
    }
    await expect(title).toHaveText('Beheer je club op één plek.')
    await expect(page.getByTestId('landing-get-started')).toHaveText('Aan de slag')

    const overflows = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflows).toBe(false)
  })
})
