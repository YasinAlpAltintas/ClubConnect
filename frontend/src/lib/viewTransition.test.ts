import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefersReducedMotion, withViewTransition } from './viewTransition'

// Log in ⇄ Register glide into each other with a view transition, unless motion is reduced.

// A loose view of document, so the test can add and remove a fake startViewTransition.
const doc = document as unknown as { startViewTransition?: unknown }

function fakeTransitions() {
  let finish: () => void = () => {}
  const finished = new Promise<void>((resolve) => (finish = resolve))
  const start = vi.fn((update: () => void) => {
    update()
    return { finished }
  })
  doc.startViewTransition = start
  return { start, finish: () => finish() }
}

describe('withViewTransition', () => {
  afterEach(() => {
    delete doc.startViewTransition
    document.documentElement.removeAttribute('data-motion')
    document.documentElement.removeAttribute('data-view-transition')
  })

  it('runs the update inside a view transition and marks <html> while it runs', async () => {
    const { start, finish } = fakeTransitions()
    document.documentElement.setAttribute('data-motion', 'full')
    const update = vi.fn()

    withViewTransition(update)

    expect(start).toHaveBeenCalledOnce()
    expect(update).toHaveBeenCalledOnce()
    expect(document.documentElement).toHaveAttribute('data-view-transition', 'auth')
    finish()
    await vi.waitFor(() => expect(document.documentElement).not.toHaveAttribute('data-view-transition'))
  })

  it('changes at once with Reduce motion on', () => {
    const { start } = fakeTransitions()
    document.documentElement.setAttribute('data-motion', 'reduce')
    const update = vi.fn()

    withViewTransition(update)

    expect(start).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledOnce()
    expect(prefersReducedMotion()).toBe(true)
  })

  it('changes at once in browsers without view transitions', () => {
    document.documentElement.setAttribute('data-motion', 'full')
    const update = vi.fn()
    withViewTransition(update)
    expect(update).toHaveBeenCalledOnce()
  })
})
