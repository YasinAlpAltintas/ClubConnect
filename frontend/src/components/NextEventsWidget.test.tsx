import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import NextEventsWidget from './NextEventsWidget'
import { type ClubEventDto } from '../lib/api'

const NOW = new Date('2026-12-07T12:00:00Z')

const event = (id: string, title: string, start: string, end: string, extra: Partial<ClubEventDto> = {}): ClubEventDto => ({
  id,
  clubId: 'club-a',
  title,
  description: null,
  location: null,
  startTimeUtc: start,
  endTimeUtc: end,
  createdByMemberId: 'm-1',
  createdAtUtc: '2026-11-01T10:00:00Z',
  attendeeCount: 0,
  isAttending: false,
  attendees: [],
  ...extra,
})

const events: ClubEventDto[] = [
  event('e1', 'Demo Day', '2026-12-18T13:00:00Z', '2026-12-18T17:00:00Z', { location: 'Aula', isAttending: true }),
  event('e2', 'Last week', '2026-12-01T18:00:00Z', '2026-12-01T20:00:00Z'),
  event('e3', 'Happening now', '2026-12-07T11:00:00Z', '2026-12-07T13:00:00Z'),
  event('e4', 'Workshop', '2026-12-09T18:00:00Z', '2026-12-09T20:00:00Z', { location: 'Makerspace' }),
  event('e5', 'New Year party', '2027-01-02T19:00:00Z', '2027-01-02T23:00:00Z'),
  event('e6', 'Ended this morning', '2026-12-07T08:00:00Z', '2026-12-07T10:00:00Z'),
]

function setup(props: Partial<Parameters<typeof NextEventsWidget>[0]> = {}) {
  const onOpenEvent = vi.fn()
  const onOpenCalendar = vi.fn()
  const onRetry = vi.fn()
  render(
    <NextEventsWidget
      events={events}
      now={NOW}
      onOpenEvent={onOpenEvent}
      onOpenCalendar={onOpenCalendar}
      onRetry={onRetry}
      {...props}
    />,
  )
  return { onOpenEvent, onOpenCalendar, onRetry }
}

describe('NextEventsWidget (INC-21)', () => {
  it('shows the next 3 events that have not ended, soonest first; a running event still counts (TC-21-01)', () => {
    setup()

    expect(screen.getAllByTestId('next-events-title').map((el) => el.textContent)).toEqual([
      'Happening now',
      'Workshop',
      'Demo Day',
    ])
  })

  it('shows date, time, location and whether I am attending (TC-21-02)', () => {
    setup()

    const demoDay = screen.getAllByTestId('next-events-item')[2]
    expect(within(demoDay).getByTestId('next-events-when')).toHaveAttribute('datetime', '2026-12-18T13:00:00Z')
    expect(within(demoDay).getByTestId('next-events-when').textContent).toMatch(/18/)
    expect(within(demoDay).getByTestId('next-events-location')).toHaveTextContent('Aula')
    expect(within(demoDay).getByTestId('next-events-attending')).toHaveTextContent("You're attending")

    const workshop = screen.getAllByTestId('next-events-item')[1]
    expect(within(workshop).queryByTestId('next-events-attending')).not.toBeInTheDocument()
  })

  it('opens the calendar at the clicked event (TC-21-03)', () => {
    const { onOpenEvent } = setup()

    fireEvent.click(screen.getByRole('button', { name: /Demo Day/ }))

    expect(onOpenEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 'e1' }))
  })

  it('opens the calendar with the button', () => {
    const { onOpenCalendar } = setup()

    fireEvent.click(screen.getByTestId('next-events-open-calendar'))

    expect(onOpenCalendar).toHaveBeenCalledTimes(1)
  })

  it('shows an empty state when no events are coming (TC-21-04)', () => {
    setup({ events: [events[1], events[5]] })

    expect(screen.getByTestId('next-events-empty')).toHaveTextContent('No upcoming events.')
  })

  it('shows a loading state, and an error with retry (TC-21-05)', () => {
    const { onRetry } = setup({ isError: true })

    expect(screen.getByTestId('next-events-error')).toHaveTextContent('could not be loaded')
    fireEvent.click(screen.getByTestId('next-events-retry'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows a loading state', () => {
    setup({ isLoading: true })

    expect(screen.getByTestId('next-events-loading')).toBeInTheDocument()
  })
})
