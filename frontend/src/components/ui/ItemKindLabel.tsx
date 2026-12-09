import { useTranslation } from 'react-i18next'
import { cn } from './cn'

/** What a detail view or calendar item is (INC-88). */
export type ItemKind = 'event' | 'task' | 'request'

const KIND_TEXT: Record<ItemKind, string> = {
  event: 'text-aurora-event',
  task: 'text-aurora-task',
  request: 'text-aurora-people',
}

const KIND_EDGE: Record<ItemKind, string> = {
  event: 'border-t-4 border-t-aurora-event',
  task: 'border-t-4 border-t-aurora-task',
  request: 'border-t-4 border-t-aurora-people',
}

/** Classes for the coloured top edge of a detail view, e.g. on a Modal's panelClassName. */
export function itemKindEdge(kind: ItemKind): string {
  return KIND_EDGE[kind]
}

function KindIcon({ kind }: { kind: ItemKind }) {
  const common = {
    viewBox: '0 0 16 16',
    'aria-hidden': true,
    focusable: false,
    className: 'h-3.5 w-3.5 shrink-0',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
  if (kind === 'event') {
    return (
      <svg {...common}>
        <rect x="2" y="3" width="12" height="11" rx="2" />
        <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
      </svg>
    )
  }
  if (kind === 'task') {
    return (
      <svg {...common}>
        <rect x="2" y="2" width="12" height="12" rx="3" />
        <path d="m5 8 2 2 4-4" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3 14c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" />
    </svg>
  )
}

/** The repeat icon for recurring items (INC-88). */
export function RepeatIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
      className={cn('h-3.5 w-3.5 shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 7A5 5 0 0 1 12 4.5M13.5 9A5 5 0 0 1 4 11.5" />
      <path d="M12.5 2v3h-3M3.5 14v-3h3" />
    </svg>
  )
}

export interface ItemKindLabelProps {
  kind: ItemKind
  /** The club the item belongs to. */
  club?: string
  /** The repeat rule of a recurring item, already in words, e.g. "Every Monday". */
  repeat?: string
  className?: string
}

/** Label at the top of a detail view: icon and kind in the kind's colour, then the club and the repeat rule. */
export default function ItemKindLabel({ kind, club, repeat, className }: ItemKindLabelProps) {
  const { t } = useTranslation()
  return (
    <div
      data-testid="item-kind-label"
      data-kind={kind}
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', className)}
    >
      <span className={cn('inline-flex items-center gap-1.5 font-semibold', KIND_TEXT[kind])}>
        <KindIcon kind={kind} />
        {t(`itemKind.${kind}`)}
      </span>
      {club && (
        <span data-testid="item-kind-club" className="font-medium text-aurora-text-secondary">
          {club}
        </span>
      )}
      {repeat && (
        <span data-testid="item-kind-repeat" className="inline-flex items-center gap-1 text-aurora-text-secondary">
          <RepeatIcon />
          {t('itemKind.repeats', { rule: repeat })}
        </span>
      )}
    </div>
  )
}
