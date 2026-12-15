import { test, expect, type Page } from '@playwright/test'

// Log in ⇄ Register glide into each other: the form card and the side panel move to their new
// places (view transition). With Reduce motion on, the page changes at once.

async function countTransitions(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __transitions: number }
    w.__transitions = 0
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
    const original = doc.startViewTransition?.bind(document)
    if (original) {
      doc.startViewTransition = (cb: () => void) => {
        w.__transitions += 1
        return original(cb)
      }
    }
  })
}
const transitions = (page: Page) => page.evaluate(() => (window as unknown as { __transitions: number }).__transitions)

test.describe('Log in ⇄ Register transition', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the form card and the side panel glide to their places, both ways', async ({ page }) => {
    await countTransitions(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/#login')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')

    // Slow the animations down, so the moving card can be seen while it moves.
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Animation.enable')
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.1 })

    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect
      .poll(() =>
        page.evaluate(() =>
          document
            .getAnimations()
            .map((a) => (a.effect as KeyframeEffect | null)?.pseudoElement ?? '')
            .filter((p) => p.includes('view-transition-group')),
        ),
      )
      .toEqual(expect.arrayContaining(['::view-transition-group(auth-card)', '::view-transition-group(auth-aside)']))
    await page.screenshot({ path: test.info().outputPath('mid-transition.png') })

    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account')
    await expect(page).toHaveURL(/#register$/)
    await expect(page.locator('html')).not.toHaveAttribute('data-view-transition')

    await page.getByRole('button', { name: 'Log in' }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')
    expect(await transitions(page)).toBe(2)

    // The browser's Back button glides too.
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account')
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')
    expect(await transitions(page)).toBe(4)
  })

  test('with Reduce motion the page changes at once', async ({ page }) => {
    await countTransitions(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/#login')
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account')
    expect(await transitions(page)).toBe(0)
  })
})
