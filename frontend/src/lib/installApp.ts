// INC-102: install ClubConnect as an app (PWA).

/** Chrome and Edge fire this when the app can be installed; it is not in the DOM types yet. */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/**
 * Keeps the browser's install prompt for the "Install now" button instead of letting the browser
 * show its own banner. Call once at start-up, before the browser fires the event.
 */
export function initInstallPrompt(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installedNow = true
    notify()
  })
}

/** Whether "Install now" can show the browser's own install prompt (Chrome, Edge, Android). */
export function canPromptInstall(): boolean {
  return deferredPrompt !== null
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Shows the browser's install prompt; the prompt can only be used once. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = deferredPrompt
  if (!prompt) return 'unavailable'
  deferredPrompt = null
  notify()
  await prompt.prompt()
  const { outcome } = await prompt.userChoice
  return outcome
}

/** Whether ClubConnect runs as the installed app (its own window, no browser bar). */
export function isRunningInstalled(): boolean {
  if (typeof window === 'undefined') return false
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return installedNow || standalone || iosStandalone
}

export type InstallPlatform = 'ios' | 'android' | 'desktop'

/** Which install steps to show first. */
export function detectPlatform(userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
  if (/Android/i.test(userAgent)) return 'android'
  return 'desktop'
}

/** Registers the service worker (production only); a failure only means the app is not installable. */
export function registerServiceWorker(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Not installable in this browser or on this connection; the site works as before.
    })
  })
}
