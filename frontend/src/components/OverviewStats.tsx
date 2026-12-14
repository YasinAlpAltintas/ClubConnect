import { useTranslation } from 'react-i18next'
import { isAssignedTo, type ClubEventDto, type ClubMemberDto, type ClubTaskDto } from '../lib/api'
import { Card, cn } from './ui'

// Redesign: the overview opens with three numbers (next event, open tasks, members) and every
// panel carries a small icon in the colour of its kind.

const KIND_ICON = {
  event: 'M7 3v3M17 3v3M3.5 9h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5z',
  task: 'M9 11.5l2.5 2.5L16 9.5M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z',
  people: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.6a3 3 0 0 1 0 5.8',
} as const

const KIND_TINT = {
  event: 'bg-aurora-event/10 text-aurora-event',
  task: 'bg-aurora-task/10 text-aurora-task',
  people: 'bg-aurora-people/10 text-aurora-people',
} as const

export type OverviewKind = keyof typeof KIND_ICON

/** A small square with the icon of a kind, on a soft tint of its colour. */
export function KindChip({ kind, className }: { kind: OverviewKind; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', KIND_TINT[kind], className)}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d={KIND_ICON[kind]} />
      </svg>
    </span>
  )
}

export interface OverviewStatsProps {
  events: ClubEventDto[]
  tasks: ClubTaskDto[]
  memberId: string
  /** Admins: the club's members. Without it the third number is "your tasks". */
  members?: ClubMemberDto[]
  /** The current time; only for tests. */
  now?: Date
}

function Stat({ kind, label, value, sub, testId }: { kind: OverviewKind; label: string; value: string; sub: string; testId: string }) {
  return (
    <Card padding="md" data-testid={testId} className="transition-shadow hover:shadow-aurora-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-aurora-text-secondary">{label}</p>
        <KindChip kind={kind} />
      </div>
      <p data-testid={`${testId}-value`} className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-aurora-text tabular-nums">
        {value}
      </p>
      <p className="mt-1 truncate text-xs text-aurora-text-secondary">{sub}</p>
    </Card>
  )
}

export default function OverviewStats({ events, tasks, memberId, members, now = new Date() }: OverviewStatsProps) {
  const { t, i18n } = useTranslation()

  const next = events
    .filter((event) => new Date(event.endTimeUtc).getTime() > now.getTime())
    .sort((a, b) => new Date(a.startTimeUtc).getTime() - new Date(b.startTimeUtc).getTime())[0]
  const open = tasks.filter((task) => task.status !== 'done')
  const todo = open.filter((task) => task.status === 'todo').length
  const inProgress = open.length - todo
  const mine = open.filter((task) => isAssignedTo(task, memberId)).length

  // "Tue 15": the weekday, then the day of the month.
  const nextStart = next ? new Date(next.startTimeUtc) : undefined
  const nextValue = nextStart
    ? `${new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(nextStart)} ${nextStart.getDate()}`
    : t('overview.stats.none')
  const nextSub = next
    ? next.attendeeCount
      ? t('overview.stats.nextEventGoing', { title: next.title, count: next.attendeeCount })
      : next.title
    : t('overview.stats.nothingPlanned')

  return (
    <section aria-label={t('overview.stats.label')} className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Stat kind="event" testId="overview-stat-next-event" label={t('overview.stats.nextEvent')} value={nextValue} sub={nextSub} />
      <Stat
        kind="task"
        testId="overview-stat-open-tasks"
        label={t('overview.stats.openTasks')}
        value={String(open.length)}
        sub={t('overview.stats.openTasksSplit', { todo, inProgress })}
      />
      {members ? (
        <Stat
          kind="people"
          testId="overview-stat-members"
          label={t('overview.stats.members')}
          value={String(members.length)}
          sub={t('overview.stats.admins', { count: members.filter((m) => m.role === 'Club Admin').length })}
        />
      ) : (
        <Stat
          kind="people"
          testId="overview-stat-mine"
          label={t('overview.stats.yourTasks')}
          value={String(mine)}
          sub={t('overview.stats.assignedToYou')}
        />
      )}
    </section>
  )
}
