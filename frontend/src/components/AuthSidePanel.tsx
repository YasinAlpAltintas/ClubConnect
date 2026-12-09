import { useTranslation } from 'react-i18next'
import { Badge, cn } from './ui'

type PreviewKind = 'event' | 'task' | 'item'

const KIND_STYLE: Record<PreviewKind, { text: string; edge: string; icon: string }> = {
  event: {
    text: 'text-aurora-event',
    edge: 'border-l-aurora-event',
    icon: 'M7 3v3M17 3v3M3.5 9h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5z',
  },
  task: {
    text: 'text-aurora-task',
    edge: 'border-l-aurora-task',
    icon: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 12l3 3 5-6',
  },
  item: {
    text: 'text-aurora-people',
    edge: 'border-l-aurora-people',
    icon: 'M20 7.5 19.4 18a2 2 0 0 1-2 1.9H6.6a2 2 0 0 1-2-1.9L4 7.5M3 4.5h18v3H3zM10 11.5h4',
  },
}

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={cn('h-4 w-4 shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  )
}

/**
 * Login side panel (INC-68): a preview card "This week in your clubs" with an event, a task and an
 * item, each with its club and a status. Example content, shown on desktop only.
 */
export function LoginPreview() {
  const { t } = useTranslation()
  const rows: { kind: PreviewKind; name: string; when: string; club: string; status: string }[] = [
    { kind: 'event', name: t('login.preview.eventName'), when: t('login.preview.eventWhen'), club: t('login.preview.clubA'), status: t('login.preview.eventStatus') },
    { kind: 'task', name: t('login.preview.taskName'), when: t('login.preview.taskWhen'), club: t('login.preview.clubA'), status: t('login.preview.taskStatus') },
    { kind: 'item', name: t('login.preview.itemName'), when: t('login.preview.itemWhen'), club: t('login.preview.clubB'), status: t('login.preview.itemStatus') },
  ]
  return (
    <aside data-testid="login-preview" aria-labelledby="login-preview-title" className="w-full max-w-md">
      <h2 id="login-preview-title" className="text-lg font-semibold text-aurora-text">
        {t('login.preview.title')}
      </h2>
      <p className="mt-1 text-sm text-aurora-text-secondary">{t('login.preview.subtitle')}</p>
      <ul className="mt-5 space-y-3">
        {rows.map((row) => (
          <li
            key={row.kind}
            data-testid={`login-preview-${row.kind}`}
            className={cn(
              'rounded-xl border-l-4 bg-aurora-surface p-4 shadow-aurora-1 ring-1 ring-aurora-border',
              KIND_STYLE[row.kind].edge,
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', KIND_STYLE[row.kind].text)}>
                <Icon d={KIND_STYLE[row.kind].icon} />
                {t(`login.preview.${row.kind}`)}
              </span>
              <Badge size="sm">{row.club}</Badge>
            </div>
            <p className="mt-2 font-semibold text-aurora-text">{row.name}</p>
            <div className="mt-1 flex items-center justify-between gap-3 text-xs text-aurora-text-secondary">
              <span>{row.when}</span>
              <Badge tone="primary" size="sm">
                {row.status}
              </Badge>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  )
}

/** Register side panel (INC-68): what the visitor gets with an account. Desktop only. */
export function RegisterBenefits() {
  const { t } = useTranslation()
  const items: { key: 'one' | 'two' | 'three'; kind: PreviewKind }[] = [
    { key: 'one', kind: 'event' },
    { key: 'two', kind: 'task' },
    { key: 'three', kind: 'item' },
  ]
  return (
    <aside data-testid="register-benefits" aria-labelledby="register-benefits-title" className="w-full max-w-md">
      <h2 id="register-benefits-title" className="text-lg font-semibold text-aurora-text">
        {t('register.benefits.title')}
      </h2>
      <ul className="mt-5 space-y-4">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-3">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-aurora-surface ring-1 ring-aurora-border',
                KIND_STYLE[item.kind].text,
              )}
            >
              <Icon d={KIND_STYLE[item.kind].icon} className="h-5 w-5" />
            </span>
            <p className="pt-1.5 text-sm text-aurora-text">{t(`register.benefits.${item.key}`)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-aurora-text-secondary">{t('register.benefits.free')}</p>
    </aside>
  )
}
