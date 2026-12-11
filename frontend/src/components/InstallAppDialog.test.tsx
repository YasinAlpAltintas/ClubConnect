import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import InstallAppDialog from './InstallAppDialog'
import { detectPlatform, initInstallPrompt } from '../lib/installApp'
import '../i18n'

// INC-102: install ClubConnect as an app.

initInstallPrompt()

function fireInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: string }>
  }
  event.prompt = vi.fn(() => Promise.resolve())
  event.userChoice = Promise.resolve({ outcome })
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('InstallAppDialog (INC-102)', () => {
  it('shows steps for iPhone, Android and computer, the current device first, with the iPhone push note', () => {
    render(<InstallAppDialog onClose={() => {}} platform="android" />)

    const sections = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(sections).toEqual(['Android', 'iPhone or iPad', 'Computer'])
    expect(screen.getByTestId('install-steps-ios')).toHaveTextContent('Add to Home Screen')
    expect(screen.getByTestId('install-steps-android')).toHaveTextContent('Install app')
    expect(screen.getByTestId('install-steps-desktop')).toHaveTextContent('Chrome or Edge')
    expect(screen.getByTestId('install-ios-push-note')).toHaveTextContent('push notifications only work once ClubConnect is installed')
  })

  it('has no "Install now" when the browser offers no install prompt', () => {
    render(<InstallAppDialog onClose={() => {}} platform="desktop" />)
    expect(screen.queryByTestId('install-app-now')).not.toBeInTheDocument()
  })

  it('"Install now" shows the browser install prompt where the browser supports it', async () => {
    const event = fireInstallPrompt('dismissed')
    expect(event.defaultPrevented).toBe(true)
    render(<InstallAppDialog onClose={() => {}} platform="desktop" />)

    fireEvent.click(screen.getByTestId('install-app-now'))

    await waitFor(() => expect(screen.getByTestId('install-app-dismissed')).toBeInTheDocument())
    expect(event.prompt).toHaveBeenCalledOnce()
    // The prompt can be used only once.
    expect(screen.queryByTestId('install-app-now')).not.toBeInTheDocument()
  })

  it('says so once the app is installed', () => {
    render(<InstallAppDialog onClose={() => {}} platform="desktop" />)
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(screen.getByTestId('install-app-installed')).toBeInTheDocument()
  })

  it('picks the steps from the user agent', () => {
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios')
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android')
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop')
  })
})
