import { flushSync } from 'react-dom'

// Smooth switch between Log in and Register: the browser's View Transitions API moves the form
// card and the side panel to their new places while their content crossfades. Without the API,
// or with Reduce motion on (INC-56), the page changes at once, as before.

type DocumentWithTransitions = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void>; ready?: Promise<void> }
}

/** Reduce motion is on: the member chose On, or chose System and the device asks for less motion. */
export function prefersReducedMotion(): boolean {
  if (typeof document === 'undefined') return true
  const choice = document.documentElement.getAttribute('data-motion')
  if (choice === 'reduce') return true
  if (choice === 'full') return false
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

/**
 * Runs a React state update inside a view transition when the browser supports it and motion is
 * allowed; otherwise runs it right away. While it runs, `data-view-transition` on <html> turns the
 * usual page entrance off, so the two animations do not stack.
 */
export function withViewTransition(update: () => void): void {
  const doc = (typeof document === 'undefined' ? undefined : document) as DocumentWithTransitions | undefined
  if (!doc?.startViewTransition || prefersReducedMotion()) {
    update()
    return
  }
  const root = doc.documentElement
  root.setAttribute('data-view-transition', 'auth')
  const transition = doc.startViewTransition(() => {
    flushSync(update)
  })
  // A transition that is skipped (e.g. another one starts) rejects `ready`; the page is fine then.
  transition.ready?.catch(() => {})
  void transition.finished.finally(() => root.removeAttribute('data-view-transition'))
}
