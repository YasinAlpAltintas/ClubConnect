import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import KanbanBoard from '../components/KanbanBoard'
import ClubCalendarGrid from '../components/ClubCalendarGrid'
import ClubMembersTable from '../components/ClubMembersTable'
import ThemeToggle from '../components/ThemeToggle'
import LanguageToggle from '../components/LanguageToggle'
import { AppHeader, Button, Card } from '../components/ui'
import { type ClubEventDto, type ClubMemberDto, type ClubTaskDto } from '../lib/api'

export interface LandingPageProps {
  onGetStarted: () => void
  onLogin: () => void
}

// Example data for the live previews. The previews render the real app components,
// so they always match the current look, theme and language of ClubConnect.
// The calendar preview always shows the current month.
const TODAY = new Date()
const PREVIEW_DATE = new Date(TODAY.getFullYear(), TODAY.getMonth(), 1)

const PREVIEW_TASKS: ClubTaskDto[] = [
  { id: 'p-t1', clubId: 'preview', title: 'Book the sports hall', description: 'Reserve the main hall for Demo Day.', status: 'todo', assigneeMemberId: 'p-m2', assigneeDisplayName: 'Sara Peeters', createdAtUtc: '2026-11-20T10:00:00Z' },
  { id: 'p-t2', clubId: 'preview', title: 'Order new servo motors', description: null, status: 'todo', assigneeMemberId: null, assigneeDisplayName: null, createdAtUtc: '2026-11-21T10:00:00Z' },
  { id: 'p-t3', clubId: 'preview', title: 'Update the sponsor deck', description: 'Add photos from the last competition.', status: 'in_progress', assigneeMemberId: 'p-m1', assigneeDisplayName: 'Alex Janssens', createdAtUtc: '2026-11-22T10:00:00Z' },
  { id: 'p-t4', clubId: 'preview', title: 'Send the November newsletter', description: null, status: 'done', assigneeMemberId: 'p-m3', assigneeDisplayName: 'Lena Maes', createdAtUtc: '2026-11-23T10:00:00Z' },
]

const previewEvent = (id: string, title: string, day: number, startHour: number, endHour: number, location: string): ClubEventDto => ({
  id,
  clubId: 'preview',
  title,
  description: null,
  location,
  startTimeUtc: new Date(PREVIEW_DATE.getFullYear(), PREVIEW_DATE.getMonth(), day, startHour).toISOString(),
  endTimeUtc: new Date(PREVIEW_DATE.getFullYear(), PREVIEW_DATE.getMonth(), day, endHour).toISOString(),
  createdByMemberId: 'p-m1',
  createdAtUtc: '2026-11-15T10:00:00Z',
  attendeeCount: 0,
  isAttending: false,
  attendees: [],
})

const PREVIEW_EVENTS: ClubEventDto[] = [
  previewEvent('p-e1', 'Line-follower Challenge', 4, 14, 16, 'Lab 2'),
  previewEvent('p-e2', 'Weekly workshop', 8, 18, 20, 'Makerspace'),
  previewEvent('p-e3', 'Board meeting', 16, 19, 20, 'Online'),
  previewEvent('p-e4', 'Demo Day', 18, 13, 17, 'Aula'),
]

const PREVIEW_MEMBERS: ClubMemberDto[] = [
  { memberId: 'p-m1', displayName: 'Alex Janssens', email: 'alex@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-01T10:00:00Z' },
  { memberId: 'p-m2', displayName: 'Sara Peeters', email: 'sara@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-03T10:00:00Z' },
  { memberId: 'p-m3', displayName: 'Lena Maes', email: 'lena@example.com', role: 'Club Member', joinedAtUtc: '2026-11-02T10:00:00Z' },
]

/** A non-interactive live preview of a real app screen, labelled for screen readers. */
function Preview({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
  return (
    <figure data-testid={testId} className="min-w-0">
      <div
        inert
        className="pointer-events-none overflow-hidden rounded-2xl bg-aurora-bg p-3 shadow-aurora-2 ring-1 ring-aurora-border sm:p-4"
      >
        {children}
      </div>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  )
}

/**
 * Public landing page for visitors who are not logged in (INC-49).
 * Explains what ClubConnect offers before the visitor signs up or logs in.
 */
export default function LandingPage({ onGetStarted, onLogin }: LandingPageProps) {
  const { t } = useTranslation()

  const features = [
    {
      key: 'calendar',
      preview: (
        <ClubCalendarGrid events={PREVIEW_EVENTS} clubName="Leuven Robotics Club" initialDate={PREVIEW_DATE} />
      ),
    },
    {
      key: 'members',
      preview: <ClubMembersTable members={PREVIEW_MEMBERS} />,
    },
  ] as const

  return (
    <div className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text">
      <AppHeader
        end={
          <>
            <ThemeToggle />
            <LanguageToggle />
            <a
              href="#login"
              data-testid="landing-nav-login"
              className="rounded-xl px-3 py-2 text-xs font-semibold text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
            >
              {t('landing.nav.login')}
            </a>
          </>
        }
      />

      <main className="flex-1">
        {/* Hero: headline, one sentence, two actions, and the real task board */}
        <section
          aria-labelledby="landing-title"
          className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16"
        >
          <div className="min-w-0 lg:col-span-5">
            <h1
              id="landing-title"
              data-testid="landing-title"
              className="text-4xl font-bold tracking-tight break-words text-aurora-text sm:text-5xl"
            >
              {t('landing.hero.title')}
            </h1>
            <p className="mt-4 max-w-md text-lg text-aurora-text-secondary">{t('landing.hero.subtitle')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" data-testid="landing-get-started" onClick={onGetStarted}>
                {t('landing.hero.getStarted')}
              </Button>
              <Button size="lg" variant="secondary" data-testid="landing-login" onClick={onLogin}>
                {t('landing.hero.login')}
              </Button>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-7">
            <Preview label={t('landing.previews.tasks')} testId="landing-preview-tasks">
              <KanbanBoard tasks={PREVIEW_TASKS} />
            </Preview>
          </div>
        </section>

        {/* Features with live previews of the real screens */}
        <section aria-labelledby="landing-features-title" className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="landing-features-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t('landing.features.title')}
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">
            {(['tasks', 'calendar', 'members'] as const).map((key) => (
              <li key={key}>
                <Card padding="md" className="h-full">
                  <h3 className="font-semibold text-aurora-text">{t(`landing.features.${key}.title`)}</h3>
                  <p className="mt-1 text-sm text-aurora-text-secondary">{t(`landing.features.${key}.text`)}</p>
                </Card>
              </li>
            ))}
          </ul>
          <div className="mt-10 space-y-12">
            {features.map(({ key, preview }, index) => (
              <div key={key} className="grid items-center gap-8 lg:grid-cols-12">
                <div className={`min-w-0 lg:col-span-4 ${index % 2 === 1 ? 'lg:order-2' : ''}`}>
                  <h3 className="text-xl font-bold tracking-tight">{t(`landing.features.${key}.title`)}</h3>
                  <p className="mt-2 text-aurora-text-secondary">{t(`landing.features.${key}.detail`)}</p>
                </div>
                <div className="min-w-0 lg:col-span-8">
                  <Preview label={t(`landing.previews.${key}`)} testId={`landing-preview-${key}`}>
                    {preview}
                  </Preview>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* How it works in three steps */}
        <section aria-labelledby="landing-how-title" className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="landing-how-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t('landing.how.title')}
          </h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3" data-testid="landing-steps">
            {([1, 2, 3] as const).map((step) => (
              <li key={step}>
                <Card padding="md" className="h-full">
                  <span className="text-sm font-bold text-aurora-primary" aria-hidden="true">
                    {step}
                  </span>
                  <h3 className="mt-2 font-semibold text-aurora-text">{t(`landing.how.step${step}.title`)}</h3>
                  <p className="mt-1 text-sm text-aurora-text-secondary">{t(`landing.how.step${step}.text`)}</p>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        {/* Final call to action */}
        <section aria-labelledby="landing-cta-title" className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <Card padding="lg" className="text-center">
            <h2 id="landing-cta-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t('landing.cta.title')}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-aurora-text-secondary">{t('landing.cta.text')}</p>
            <Button size="lg" className="mt-6" data-testid="landing-cta-get-started" onClick={onGetStarted}>
              {t('landing.hero.getStarted')}
            </Button>
          </Card>
        </section>
      </main>

      <footer data-testid="landing-footer" className="border-t border-aurora-border">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-aurora-text-muted sm:px-6">
          <span className="font-semibold text-aurora-text-secondary">{t('app.name')}</span>
          <span>{t('landing.footer.rights', { year: new Date().getFullYear() })}</span>
        </div>
      </footer>
    </div>
  )
}
