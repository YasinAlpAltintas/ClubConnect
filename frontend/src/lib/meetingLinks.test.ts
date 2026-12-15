import { describe, expect, it } from 'vitest'
import { isHttpsUrl, isOnline, meetingService, teamsNewMeetingUrl } from './meetingLinks'

// INC-108: online events.

describe('meeting links', () => {
  it('recognises the service of a meeting link', () => {
    expect(meetingService('https://teams.microsoft.com/l/meetup-join/19%3a123')).toBe('teams')
    expect(meetingService('https://teams.live.com/meet/9123')).toBe('teams')
    expect(meetingService('https://kuleuven.zoom.us/j/123456')).toBe('zoom')
    expect(meetingService('https://meet.google.com/abc-defg-hij')).toBe('meet')
    expect(meetingService('https://ku.webex.com/meet/x')).toBe('webex')
    expect(meetingService('https://notteams.microsoft.com.evil.example/x')).toBe('other')
    expect(meetingService('not a link')).toBe('other')
  })

  it('only accepts full https addresses', () => {
    expect(isHttpsUrl('https://zoom.us/j/1')).toBe(true)
    expect(isHttpsUrl('  https://zoom.us/j/1  ')).toBe(true)
    expect(isHttpsUrl('http://zoom.us/j/1')).toBe(false)
    expect(isHttpsUrl('zoom.us/j/1')).toBe(false)
    expect(isHttpsUrl('javascript:alert(1)')).toBe(false)
  })

  it('opens a new Teams meeting with the title, times and description filled in', () => {
    const url = new URL(
      teamsNewMeetingUrl({
        title: ' Board meeting ',
        start: new Date('2026-12-20T17:00:00Z'),
        end: new Date('2026-12-20T18:30:00Z'),
        description: 'Agenda in ClubConnect',
      }),
    )
    expect(url.origin + url.pathname).toBe('https://teams.microsoft.com/l/meeting/new')
    expect(url.searchParams.get('subject')).toBe('Board meeting')
    expect(url.searchParams.get('startTime')).toBe('2026-12-20T17:00:00.000Z')
    expect(url.searchParams.get('endTime')).toBe('2026-12-20T18:30:00.000Z')
    expect(url.searchParams.get('content')).toBe('Agenda in ClubConnect')
    expect(teamsNewMeetingUrl({ title: '' })).toBe('https://teams.microsoft.com/l/meeting/new')
  })

  it('online and hybrid count as online', () => {
    expect([isOnline('online'), isOnline('hybrid'), isOnline('on_site'), isOnline(undefined)]).toEqual([true, true, false, false])
  })
})
