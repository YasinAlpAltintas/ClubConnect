import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import {
  canPromptInstall,
  detectPlatform,
  isRunningInstalled,
  promptInstall,
  subscribeInstallPrompt,
  type InstallPlatform,
} from '../lib/installApp'
import { Alert, Button, Modal } from './ui'

export interface InstallAppDialogProps {
  onClose: () => void
  /** For tests: which steps come first. */
  platform?: InstallPlatform
}

const PLATFORMS: InstallPlatform[] = ['ios', 'android', 'desktop']

/**
 * "Install the app" (INC-102): "Install now" where the browser supports it, and short steps
 * for iPhone, Android and computer, the current device first.
 */
export default function InstallAppDialog({ onClose, platform = detectPlatform() }: InstallAppDialogProps) {
  const { t } = useTranslation()
  const canPrompt = useSyncExternalStore(subscribeInstallPrompt, canPromptInstall, () => false)
  const installed = useSyncExternalStore(subscribeInstallPrompt, isRunningInstalled, () => false)
  const [outcome, setOutcome] = useState<'accepted' | 'dismissed' | null>(null)
  const ordered = [platform, ...PLATFORMS.filter((p) => p !== platform)]

  return (
    <Modal onClose={onClose} labelledBy="install-app-title" size="md" closeOnBackdropClick data-testid="install-app-dialog">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="install-app-title" className="text-lg font-bold text-aurora-text">
            {t('install.title')}
          </h2>
          <p className="mt-1 text-sm text-aurora-text-secondary">{t('install.intro')}</p>
        </div>
        <img src="/icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl" />
      </div>

      {installed ? (
        <Alert tone="success" data-testid="install-app-installed" className="mt-4">
          {t('install.installed')}
        </Alert>
      ) : (
        canPrompt && (
          <Button
            className="mt-4"
            data-testid="install-app-now"
            onClick={async () => setOutcome(await promptInstall().then((r) => (r === 'unavailable' ? null : r)))}
          >
            {t('install.now')}
          </Button>
        )
      )}
      {outcome === 'dismissed' && (
        <p data-testid="install-app-dismissed" className="mt-2 text-xs text-aurora-text-secondary">
          {t('install.dismissed')}
        </p>
      )}

      <div className="mt-5 space-y-4">
        {ordered.map((p) => (
          <section key={p} data-testid={`install-steps-${p}`} aria-labelledby={`install-steps-${p}-title`}>
            <h3 id={`install-steps-${p}-title`} className="text-sm font-semibold text-aurora-text">
              {t(`install.platforms.${p}.title`)}
            </h3>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-aurora-text-secondary">
              {(t(`install.platforms.${p}.steps`, { returnObjects: true }) as string[]).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {p === 'ios' && (
              <p data-testid="install-ios-push-note" className="mt-1 text-xs text-aurora-text-muted">
                {t('install.platforms.ios.pushNote')}
              </p>
            )}
          </section>
        ))}
      </div>

      <div className="mt-6 flex justify-end">
        <Button variant="secondary" data-testid="install-app-close" onClick={onClose}>
          {t('install.close')}
        </Button>
      </div>
    </Modal>
  )
}
