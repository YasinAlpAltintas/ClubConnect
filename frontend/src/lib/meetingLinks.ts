// INC-108: online events. A link to start a Teams meeting with the details filled in, and which
// service a pasted meeting link belongs to (for the "Join in …" button).

export type EventMode = 'on_site' | 'online' | 'hybrid'
export type MeetingService = 'teams' | 'zoom' | 'meet' | 'webex' | 'other'

export function isOnline(mode: EventMode | undefined | null): boolean {
  return mode === 'online' || mode === 'hybrid'
}

/** A full https:// address with a host, as the API requires. */
export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname.length > 0
  } catch {
    return false
  }
}

export function meetingService(link: string): MeetingService {
  let host = ''
  try {
    host = new URL(link).hostname.toLowerCase()
  } catch {
    return 'other'
  }
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`)
  if (is('teams.microsoft.com') || is('teams.live.com')) return 'teams'
  if (is('zoom.us')) return 'zoom'
  if (is('meet.google.com')) return 'meet'
  if (is('webex.com')) return 'webex'
  return 'other'
}

/**
 * Opens Teams' "New meeting" screen with the title, start, end and description filled in. The
 * organiser saves it there and pastes the join link back. No sign-in to ClubConnect is needed.
 */
export function teamsNewMeetingUrl({ title, start, end, description }: { title: string; start?: Date; end?: Date; description?: string }): string {
  const params = new URLSearchParams()
  if (title.trim()) params.set('subject', title.trim())
  if (start && !isNaN(start.getTime())) params.set('startTime', start.toISOString())
  if (end && !isNaN(end.getTime())) params.set('endTime', end.toISOString())
  if (description?.trim()) params.set('content', description.trim())
  const query = params.toString()
  return `https://teams.microsoft.com/l/meeting/new${query ? `?${query}` : ''}`
}
