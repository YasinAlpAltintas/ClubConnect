import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { startPreferencesSync } from '../lib/preferencesSync'

const ERROR_VISIBLE_MS = 6000

/** While a member is logged in, saves preference changes to their account (INC-58). */
export default function PreferencesSync({ token }: { token: string }) {
  const { t } = useTranslation()
  const [failedAt, setFailedAt] = useState<number | null>(null)

  useEffect(() => startPreferencesSync(token, () => setFailedAt(Date.now())), [token])

  useEffect(() => {
    if (failedAt === null) return
    const timer = setTimeout(() => setFailedAt(null), ERROR_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [failedAt])

  if (failedAt === null) return null
  return (
    <div
      role="alert"
      data-testid="preferences-save-error"
      className="animate-toast-in fixed bottom-4 left-1/2 z-50 w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 rounded-xl bg-aurora-surface px-4 py-3 text-sm text-aurora-danger-bright shadow-aurora-3 ring-1 ring-aurora-danger/40"
    >
      {t('preferences.saveFailed')}
    </div>
  )
}
