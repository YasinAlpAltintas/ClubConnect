import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type SupportedLanguage } from '../i18n'
import { useTheme } from '../lib/useTheme'

export interface UserMenuProps {
  displayName?: string | null
  email: string
  onLogout: () => void
  /** Test id of the Log out item; pages keep their existing ids. */
  logoutTestId?: string
}

/** Up to two initials from the display name, or the first letter of the email. */
export function initialsOf(displayName: string | null | undefined, email: string): string {
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (email.trim()[0] ?? '?').toUpperCase()
}

const itemClass =
  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-aurora-text hover:bg-aurora-elevated focus-visible:bg-aurora-elevated focus-visible:outline-none'

/**
 * Avatar menu at the right of the top bar (INC-64): theme, language and log out in one place.
 * Profile and Settings join it once the Settings page exists (INC-54).
 */
export default function UserMenu({ displayName, email, onLogout, logoutTestId = 'user-menu-logout' }: UserMenuProps) {
  const { t, i18n } = useTranslation()
  const { theme, toggleTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const name = displayName?.trim() || email

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function toggleLanguage() {
    const next: SupportedLanguage = i18n.language === 'nl-BE' ? 'en' : 'nl-BE'
    void i18n.changeLanguage(next)
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        data-testid="user-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('header.accountMenu', { name })}
        title={name}
        onClick={() => setOpen((v) => !v)}
        className="btn-tactile flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-aurora-primary text-xs font-bold text-aurora-on-accent ring-2 ring-aurora-border hover:ring-aurora-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
      >
        <span aria-hidden="true">{initialsOf(displayName, email)}</span>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          data-testid="user-menu"
          aria-label={t('header.accountMenu', { name })}
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-aurora-border bg-aurora-surface p-1.5 shadow-aurora-3"
        >
          <div className="border-b border-aurora-border px-3 py-2">
            <p className="truncate text-sm font-semibold text-aurora-text" data-testid="user-menu-name">
              {name}
            </p>
            {displayName?.trim() && <p className="truncate text-xs text-aurora-text-muted">{email}</p>}
          </div>
          <div className="py-1">
            <button type="button" role="menuitem" data-testid="user-menu-theme" className={itemClass} onClick={toggleTheme}>
              <span>{t('header.theme')}</span>
              <span className="text-xs text-aurora-text-secondary">
                {theme === 'dark' ? t('header.themeDark') : t('header.themeLight')}
              </span>
            </button>
            <button type="button" role="menuitem" data-testid="user-menu-language" className={itemClass} onClick={toggleLanguage}>
              <span>{t('header.language')}</span>
              <span className="text-xs text-aurora-text-secondary">{i18n.language === 'nl-BE' ? 'Nederlands' : 'English'}</span>
            </button>
          </div>
          <div className="border-t border-aurora-border pt-1">
            <button
              type="button"
              role="menuitem"
              data-testid={logoutTestId}
              className={itemClass}
              onClick={() => {
                setOpen(false)
                onLogout()
              }}
            >
              {t('lobby.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
