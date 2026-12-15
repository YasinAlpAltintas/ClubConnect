import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ClubCalendarGrid from './ClubCalendarGrid'
import { type ClubEventDto } from '../lib/api'
import '../i18n'

// INC-108: an event is on site, online or both.

const base: ClubEventDto = {
  id: 'evt-1',
  clubId: 'club-a',
  title: 'Board call',
  description: null,
  location: null,
  startTimeUtc: new Date(2026, 10, 18, 19).toISOString(),
  endTimeUtc: new Date(2026, 10, 18, 20).toISOString(),
  createdByMemberId: 'm',
  createdAtUtc: '2026-11-01T10:00:00Z',
}

function renderAdmin(events: ClubEventDto[] = [], createEventFn = vi.fn()) {
  return render(
    <ClubCalendarGrid events={events} clubName="Robotics" clubId="club-a" token="t" isAdmin initialDate={new Date(2026, 10, 15)} createEventFn={createEventFn} />,
  )
}

describe('event format (INC-108)', () => {
  it('asks only the place on site, only the link online, and both for Both', () => {
    renderAdmin()
    fireEvent.click(screen.getByTestId('calendar-new-event-btn'))

    expect(screen.getByTestId('new-event-mode-on_site')).toBeChecked()
    expect(screen.getByTestId('new-event-location-input')).toBeInTheDocument()
    expect(screen.queryByTestId('new-event-link-input')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('new-event-mode-online'))
    expect(screen.queryByTestId('new-event-location-input')).not.toBeInTheDocument()
    expect(screen.getByTestId('new-event-link-input')).toBeInTheDocument()
    expect(screen.getByTestId('new-event-create-teams')).toHaveAttribute('href', expect.stringContaining('https://teams.microsoft.com/l/meeting/new'))

    fireEvent.click(screen.getByTestId('new-event-mode-hybrid'))
    expect(screen.getByTestId('new-event-location-input')).toBeInTheDocument()
    expect(screen.getByTestId('new-event-link-input')).toBeInTheDocument()
  })

  it('needs a full https link for an online event, and sends mode and link', async () => {
    const createEventFn = vi.fn().mockResolvedValue({ ...base, mode: 'online', onlineUrl: 'https://zoom.us/j/1' })
    renderAdmin([], createEventFn)
    fireEvent.click(screen.getByTestId('calendar-new-event-btn'))
    fireEvent.change(screen.getByTestId('new-event-title-input'), { target: { value: 'Board call' } })
    fireEvent.click(screen.getByTestId('new-event-mode-online'))

    fireEvent.click(screen.getByTestId('new-event-submit-btn'))
    expect(await screen.findByTestId('new-event-error')).toHaveTextContent('Add the meeting link.')

    fireEvent.change(screen.getByTestId('new-event-link-input'), { target: { value: 'zoom.us/j/1' } })
    fireEvent.click(screen.getByTestId('new-event-submit-btn'))
    expect(await screen.findByTestId('new-event-error')).toHaveTextContent('https://')
    expect(createEventFn).not.toHaveBeenCalled()

    fireEvent.change(screen.getByTestId('new-event-link-input'), { target: { value: 'https://zoom.us/j/1' } })
    fireEvent.click(screen.getByTestId('new-event-submit-btn'))
    await waitFor(() => expect(createEventFn).toHaveBeenCalledOnce())
    expect(createEventFn.mock.calls[0][1]).toMatchObject({ mode: 'online', onlineUrl: 'https://zoom.us/j/1', location: undefined })
  })

  it('an online event shows a Join button that names the service, and an online mark in the calendar', () => {
    renderAdmin([{ ...base, mode: 'hybrid', location: 'Room 3', onlineUrl: 'https://teams.microsoft.com/l/meetup-join/abc' }])

    expect(screen.getByTestId('calendar-event-evt-1')).toContainElement(screen.getByTestId('event-online-icon'))
    fireEvent.click(screen.getByTestId('calendar-event-evt-1'))
    const join = screen.getByTestId('calendar-modal-join')
    expect(join).toHaveTextContent('Join in Teams')
    expect(join).toHaveAttribute('href', 'https://teams.microsoft.com/l/meetup-join/abc')
    expect(join).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByTestId('calendar-modal-location')).toHaveTextContent('Room 3')
  })

  it('an on-site event has no Join button', () => {
    renderAdmin([{ ...base, location: 'Lab 2' }])
    fireEvent.click(screen.getByTestId('calendar-event-evt-1'))
    expect(screen.queryByTestId('calendar-modal-join')).not.toBeInTheDocument()
  })
})
