import { useTranslation } from 'react-i18next'
import LanguageToggle from '../components/LanguageToggle'
import SiteFooter, { type InfoPageKind } from '../components/SiteFooter'
import ThemeToggle from '../components/ThemeToggle'
import { AppHeader, Card } from '../components/ui'

export interface InfoPageProps {
  kind: InfoPageKind
  /** Goes back to where the visitor came from (landing, login, register or the lobby). */
  onBack: () => void
}

/**
 * Simple page behind the footer links (INC-67). The real Privacy, Terms and Contact texts are not
 * written yet, so the page says so instead of showing a broken link.
 */
export default function InfoPage({ kind, onBack }: InfoPageProps) {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text" data-testid={`info-page-${kind}`}>
      <AppHeader
        end={
          <>
            <ThemeToggle />
            <LanguageToggle />
          </>
        }
      />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6">
        <button
          type="button"
          data-testid="info-page-back"
          onClick={onBack}
          className="cursor-pointer rounded text-xs font-medium text-aurora-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
        >
          ← {t('footer.back')}
        </button>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{t(`footer.links.${kind}`)}</h1>
        <Card className="mt-6">
          <p className="text-sm text-aurora-text-secondary">{t('footer.comingSoon')}</p>
        </Card>
      </main>
      <SiteFooter />
    </div>
  )
}
