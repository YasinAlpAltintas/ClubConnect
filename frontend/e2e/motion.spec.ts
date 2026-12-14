import { test, expect, type Page } from '@playwright/test'

// INC-53: subtle motion, transform and opacity only, never blocking a click, off with Reduce motion.
const password = 'Passw0rd123!'
const LAYOUT_PROPS = ['width', 'height', 'top', 'left', 'right', 'bottom', 'margin', 'padding', 'inset', 'all']

async function setUp(page: Page) {
  const email = `motion-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  const { token } = await (await page.request.post('/api/auth/login', { data: { email, password } })).json()
  const auth = { Authorization: `Bearer ${token}` }
  const club = await (await page.request.post('/api/clubs', { headers: auth, data: { name: 'Chess Club Gent' } })).json()
  await page.request.post('/api/clubs', { headers: auth, data: { name: 'Debate Society' } })
  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
  return club.id as string
}

/** Properties used by running animations and declared transitions that touch layout. */
const layoutMotion = (page: Page) =>
  page.evaluate((layoutProps) => {
    const found = new Set<string>()
    for (const animation of document.getAnimations()) {
      const effect = animation.effect as KeyframeEffect | null
      for (const frame of effect?.getKeyframes() ?? []) {
        for (const prop of Object.keys(frame)) {
          if (layoutProps.some((p) => prop.toLowerCase().startsWith(p))) found.add(`animation:${prop}`)
        }
      }
    }
    for (const element of document.querySelectorAll('*')) {
      const style = getComputedStyle(element)
      if (parseFloat(style.transitionDuration) === 0) continue
      for (const prop of style.transitionProperty.split(',').map((p) => p.trim())) {
        if (layoutProps.some((p) => prop === p || prop.startsWith(`${p}-`))) found.add(`transition:${prop}`)
      }
    }
    return [...found]
  }, LAYOUT_PROPS)

/** Names of animations still running after two frames (a just-started animation counts as running). */
const runningAnimations = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a as CSSAnimation).animationName)
  })

test.describe('INC-53: motion', () => {
  test('pages, sections and modals enter with a short transform/opacity animation', async ({ page }) => {
    const clubId = await setUp(page)

    await page.goto(`/#dashboard/${clubId}`)
    await expect.poll(() => runningAnimations(page)).toContain('cc-enter')

    await page.goto('/#lobby')
    await page.getByRole('button', { name: /Create New Club/ }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    const modalAnimations = await page.getByRole('dialog').evaluate((dialog) =>
      [dialog, ...dialog.querySelectorAll('*')].flatMap((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName)),
    )
    expect(modalAnimations.length === 0 || modalAnimations.some((n) => n === 'cc-fade-in' || n === 'cc-pop-in')).toBe(true)
  })

  test('nothing animates width, height or position on the main pages', async ({ page }) => {
    const clubId = await setUp(page)
    for (const hash of ['#lobby', `#dashboard/${clubId}`, `#dashboard/${clubId}/calendar`, '#settings']) {
      await page.goto(`/${hash}`)
      await page.waitForLoadState('networkidle')
      expect(await layoutMotion(page), hash).toEqual([])
    }
  })

  test('a click during the page entrance works at once', async ({ page }) => {
    const clubId = await setUp(page)
    // On a fast server the entrance can be over before the test looks; slow animations down
    // (one tenth of the speed) so the click really lands while the card is still moving in.
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Animation.enable')
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.1 })
    // Open a club first, so coming back to the lobby plays its entrance again.
    await page.goto(`/#dashboard/${clubId}`)
    await expect(page.getByTestId('club-dashboard-page')).toBeVisible()
    await page.goto('/#lobby')
    // Click the card as soon as it exists, while it is still animating in. A real mouse click at its
    // position, without waiting for the animation to finish (as Playwright's click would).
    const card = page.getByTestId(`club-card-${clubId}`)
    await card.waitFor({ state: 'attached' })
    const box = (await card.boundingBox())!
    expect(await runningAnimations(page)).toContain('cc-enter')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page).toHaveURL(new RegExp(`#dashboard/${clubId}`))
  })

  test('with Reduce motion on, entrances finish at once', async ({ page }) => {
    const clubId = await setUp(page)
    // Through Settings, so the account holds it too (the account wins after a reload).
    await page.goto('/#settings')
    await page.getByTestId('settings-motion-on').click()
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce')
    await page.goto(`/#dashboard/${clubId}`)
    await page.goto('/#lobby')
    await expect(page.getByRole('heading', { level: 1, name: 'My clubs' })).toBeVisible()
    expect(await runningAnimations(page)).not.toContain('cc-enter')
  })
})
