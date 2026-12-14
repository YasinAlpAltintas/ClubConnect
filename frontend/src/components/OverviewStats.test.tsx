import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import OverviewStats from './OverviewStats'
import { type ClubEventDto, type ClubMemberDto, type ClubTaskDto } from '../lib/api'
import '../i18n'

// Redesign: the overview opens with the next event, the open tasks and the members.

const NOW = new Date(2026, 11, 14, 12)
const event = (id: string, day: number, attendeeCount?: number): ClubEventDto => ({
  id,
  clubId: 'c',
  title: `Event ${id}`,
  description: null,
  location: null,
  startTimeUtc: new Date(2026, 11, day, 18).toISOString(),
  endTimeUtc: new Date(2026, 11, day, 20).toISOString(),
  createdByMemberId: 'm',
  createdAtUtc: '2026-12-01T10:00:00Z',
  attendeeCount,
})
const task = (id: string, status: ClubTaskDto['status'], assignee?: string): ClubTaskDto => ({
  id,
  clubId: 'c',
  title: id,
  description: null,
  status,
  createdAtUtc: '2026-12-01T10:00:00Z',
  assignees: assignee ? [{ memberId: assignee, displayName: 'Me' }] : [],
})
const tasks = [task('a', 'todo', 'me'), task('b', 'todo'), task('c', 'in_progress', 'me'), task('d', 'done', 'me')]

describe('OverviewStats (redesign)', () => {
  it('shows the next upcoming event as weekday and day, with how many go', () => {
    render(<OverviewStats events={[event('later', 20), event('past', 10), event('soon', 15, 9)]} tasks={[]} memberId="me" now={NOW} />)
    expect(screen.getByTestId('overview-stat-next-event-value')).toHaveTextContent(/^Tue 15$/)
    expect(screen.getByTestId('overview-stat-next-event')).toHaveTextContent('Event soon, 9 going')
  })

  it('says when nothing is planned', () => {
    render(<OverviewStats events={[]} tasks={[]} memberId="me" now={NOW} />)
    expect(screen.getByTestId('overview-stat-next-event')).toHaveTextContent('NoneNothing planned yet')
  })

  it('counts open tasks, split into to do and in progress', () => {
    render(<OverviewStats events={[]} tasks={tasks} memberId="me" now={NOW} />)
    expect(screen.getByTestId('overview-stat-open-tasks-value')).toHaveTextContent('3')
    expect(screen.getByTestId('overview-stat-open-tasks')).toHaveTextContent('2 to do, 1 in progress')
  })

  it('admins see the members and admins; members see their own open tasks', () => {
    const members: ClubMemberDto[] = [
      { memberId: 'me', displayName: 'Me', email: 'me@x.be', role: 'Club Admin', joinedAtUtc: '' },
      { memberId: 'b', displayName: 'B', email: 'b@x.be', role: 'Club Member', joinedAtUtc: '' },
    ]
    const { unmount } = render(<OverviewStats events={[]} tasks={tasks} memberId="me" members={members} now={NOW} />)
    expect(screen.getByTestId('overview-stat-members')).toHaveTextContent('Members21 admin')
    unmount()

    render(<OverviewStats events={[]} tasks={tasks} memberId="me" now={NOW} />)
    expect(screen.getByTestId('overview-stat-mine-value')).toHaveTextContent('2')
  })
})
