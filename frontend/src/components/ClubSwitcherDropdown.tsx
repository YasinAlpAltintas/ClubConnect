import { useState, useRef, useEffect, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { type ClubDto } from '../lib/api'
import { Badge } from './ui'
import ClubAvatar from './ClubAvatar'

export interface ClubSwitcherDropdownProps {
  clubs: ClubDto[]
  activeClubId: string | null
  onSelectClub: (clubId: string) => void
  onClearActiveClub?: () => void
  hideSingleIndicator?: boolean
  /** Fill the width of the parent, e.g. at the top of the club sidebar (INC-63). */
  fullWidth?: boolean
  /** Redesign: with `fullWidth`, the trigger is a club card with this line under the name, e.g. "Club Admin, 5 members". */
  subtitle?: string
  /** INC-73: to load the club logo. */
  token?: string
}

export default function ClubSwitcherDropdown({
  clubs,
  activeClubId,
  onSelectClub,
  hideSingleIndicator = false,
  fullWidth = false,
  subtitle,
  token,
}: ClubSwitcherDropdownProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionsRef = useRef<(HTMLButtonElement | null)[]>([])

  const activeClub = clubs.find((c) => c.id === activeClubId) ?? clubs[0] ?? null

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // Focus management when cycling with arrow keys
  useEffect(() => {
    if (isOpen && focusedIndex >= 0 && optionsRef.current[focusedIndex]) {
      optionsRef.current[focusedIndex]?.focus()
    }
  }, [isOpen, focusedIndex])

  // If user belongs to 0 clubs, do not render a switcher
  if (!clubs || clubs.length === 0) {
    return null
  }

  // If user belongs to only 1 club, show clean active indicator without dropdown complexity
  if (clubs.length === 1 && activeClub) {
    if (hideSingleIndicator) {
      return null
    }
    return (
      <div
        data-testid="single-club-indicator"
        className="flex items-center space-x-2 rounded-xl bg-aurora-surface/80 px-3 py-1.5 text-xs ring-1 ring-aurora-border shadow-xs backdrop-blur-xs"
      >
        <div data-testid="club-switcher-single" className="flex items-center space-x-2">
          <span className="h-2 w-2 rounded-full bg-aurora-success-bright" aria-hidden="true" />
          <span className="font-semibold text-aurora-text truncate max-w-[180px]">
            {activeClub.name}
          </span>
        </div>
      </div>
    )
  }

  function handleTriggerClick() {
    setIsOpen((prev) => {
      const next = !prev
      if (next) {
        // Focus the currently active club index when opening
        const currentIndex = clubs.findIndex((c) => c.id === activeClub?.id)
        setFocusedIndex(currentIndex >= 0 ? currentIndex : 0)
      }
      return next
    })
  }

  function handleTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setIsOpen(true)
      const currentIndex = clubs.findIndex((c) => c.id === activeClub?.id)
      setFocusedIndex(currentIndex >= 0 ? currentIndex : 0)
    }
  }

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      setIsOpen(false)
      triggerRef.current?.focus()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setFocusedIndex((prev) => (prev + 1) % clubs.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setFocusedIndex((prev) => (prev - 1 + clubs.length) % clubs.length)
    } else if (e.key === 'Tab') {
      setIsOpen(false)
    }
  }

  function handleSelect(clubId: string) {
    onSelectClub(clubId)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div ref={containerRef} className={`relative text-left ${fullWidth ? 'block w-full' : 'inline-block'}`} data-testid="club-switcher">
      <button
        ref={triggerRef}
        type="button"
        id="club-switcher-button"
        data-testid="club-switcher-trigger"
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('clubSwitcher.label')}
        className={
          fullWidth
            ? 'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-aurora-border bg-aurora-elevated/60 p-2 text-left transition-colors hover:bg-aurora-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary'
            : 'btn-tactile inline-flex max-w-[260px] cursor-pointer items-center justify-between gap-2 rounded-xl bg-aurora-surface px-3 py-1.5 text-xs font-semibold text-aurora-text shadow-aurora-1 ring-1 ring-aurora-border hover:bg-aurora-elevated hover:ring-aurora-primary/40 focus:outline-none focus:ring-2 focus:ring-aurora-primary/30'
        }
      >
        {fullWidth && activeClub ? (
          <>
            <ClubAvatar clubId={activeClub.id} name={activeClub.name} size="sm" colour={activeClub.colour} logoVersion={activeClub.logoVersion} token={token} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-aurora-text">{activeClub.name}</span>
              {subtitle && <span className="block truncate text-xs text-aurora-text-secondary">{subtitle}</span>}
            </span>
            <svg className="h-4 w-4 shrink-0 text-aurora-text-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 9l4-4 4 4M16 15l-4 4-4-4" />
            </svg>
          </>
        ) : (
          <>
          <span className="flex items-center space-x-2 truncate">
            <span className="h-2 w-2 shrink-0 rounded-full bg-aurora-success-bright" aria-hidden="true" />
            <span className="truncate font-medium">{activeClub?.name ?? t('clubSwitcher.selectClub')}</span>
          </span>
          {activeClub?.role && (
            <Badge size="sm" tone={activeClub.role === 'Club Admin' ? 'warning' : 'primary'}>
              {activeClub.role === 'Club Admin'
                ? t('clubSwitcher.roleAdmin')
                : t('clubSwitcher.roleMember')}
            </Badge>
          )}
          <svg
            className={`h-4 w-4 shrink-0 text-aurora-text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
          </>
        )}
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={t('clubSwitcher.selectClub')}
          onKeyDown={handleMenuKeyDown}
          className="absolute left-0 z-50 mt-2 w-72 origin-top-left rounded-xl glass-surface p-1.5 shadow-aurora-3 ring-1 ring-aurora-border focus:outline-none"
        >
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-aurora-text-muted">
            {t('clubSwitcher.label')}
          </div>
          <div className="max-h-60 overflow-y-auto space-y-0.5">
            {clubs.map((club, index) => {
              const isSelected = club.id === activeClub?.id
              return (
                <button
                  key={club.id}
                  ref={(el) => {
                    optionsRef.current[index] = el
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(club.id)}
                  className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer focus:outline-none ${
                    isSelected
                      ? 'bg-aurora-elevated text-aurora-text font-semibold ring-1 ring-aurora-border/60'
                      : 'text-aurora-text-secondary hover:bg-aurora-elevated/60 hover:text-aurora-text focus:bg-aurora-elevated'
                  }`}
                >
                  <div className="flex flex-col truncate pr-2">
                    <span className="truncate">{club.name}</span>
                    {club.role && (
                      <span className="text-[10px] text-aurora-text-muted">
                        {club.role === 'Club Admin'
                          ? t('clubSwitcher.roleAdmin')
                          : t('clubSwitcher.roleMember')}
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <svg
                      className="h-4 w-4 shrink-0 text-aurora-link"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
