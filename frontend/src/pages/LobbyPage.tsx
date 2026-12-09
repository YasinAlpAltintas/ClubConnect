import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getMemberClubs,
  createClub,
  CreateClubApiException,
  joinClub,
  JoinClubApiException,
  updateMemberProfile,
  type ClubDto,
} from '../lib/api'
import { createClubSchema } from '../schemas/club'
import { inviteCodeSchema } from '../schemas/invite'
import ClubSwitcherDropdown from '../components/ClubSwitcherDropdown'
import UserMenu from '../components/UserMenu'
import { AppHeader, Badge, Button, Card, Modal } from '../components/ui'
import { setStoredToken } from '../lib/jwt'
import SiteFooter from '../components/SiteFooter'
import { useActiveClub } from '../lib/useActiveClub'

export interface AuthenticatedMember {
  memberId: string
  email: string
  displayName?: string | null
  token?: string
}

export interface LobbyPageProps {
  member: AuthenticatedMember
  onLogout: () => void
  onSessionExpired?: () => void
  initialClubs?: ClubDto[]
  onEnterDashboard?: (clubId: string) => void
}

type ModalType = 'explore' | 'create' | 'join' | null

export default function LobbyPage({
  member,
  onLogout,
  onSessionExpired,
  initialClubs,
  onEnterDashboard,
}: LobbyPageProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const [modalType, setModalType] = useState<ModalType>(null)
  const [inviteCode, setInviteCode] = useState('')
  const [codeSubmitted, setCodeSubmitted] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [isJoiningEmpty, setIsJoiningEmpty] = useState(false)
  const [emptySuccessMessage, setEmptySuccessMessage] = useState<string | null>(null)

  // Create club form state
  const [clubName, setClubName] = useState('')
  const [clubDescription, setClubDescription] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  // Join club modal state
  const [modalInviteCode, setModalInviteCode] = useState('')
  const [modalCodeError, setModalCodeError] = useState<string | null>(null)
  const [modalFormError, setModalFormError] = useState<string | null>(null)
  const [isJoiningModal, setIsJoiningModal] = useState(false)
  const [copiedClubId, setCopiedClubId] = useState<string | null>(null)

  // Current authenticated member with dynamic profile updates
  const [currentMember, setCurrentMember] = useState<AuthenticatedMember>(member)

  function handleProfileUpdated(displayName: string, newToken?: string) {
    setCurrentMember((prev) => ({
      ...prev,
      displayName,
      token: newToken || prev.token,
    }))
    if (newToken) {
      setStoredToken(newToken)
    }
  }

  // First-time onboarding state
  const [onboardingFirstName, setOnboardingFirstName] = useState('')
  const [onboardingLastName, setOnboardingLastName] = useState('')
  const [onboardingError, setOnboardingError] = useState<string | null>(null)
  const [isOnboardingSubmitting, setIsOnboardingSubmitting] = useState(false)

  async function handleInlineSaveName(e: React.FormEvent) {
    e.preventDefault()
    setOnboardingError(null)
    const first = onboardingFirstName.trim()
    const last = onboardingLastName.trim()
    if (!first || !last) {
      setOnboardingError(t('onboarding.errors.firstNameRequired'))
      return
    }
    if (!currentMember.token) return
    setIsOnboardingSubmitting(true)
    try {
      const response = await updateMemberProfile(currentMember.token, {
        firstName: first,
        lastName: last,
      })
      handleProfileUpdated(response.displayName || `${first} ${last}`, response.token)
    } catch (err) {
      setOnboardingError(err instanceof Error ? err.message : 'Error updating profile')
    } finally {
      setIsOnboardingSubmitting(false)
    }
  }

  const { data: clubs = initialClubs ?? [], isLoading } = useQuery<ClubDto[]>({
    queryKey: ['memberClubs', member.token],
    queryFn: () => getMemberClubs(member.token),
    initialData: initialClubs,
    enabled: initialClubs === undefined && Boolean(member.token),
  })

  const { activeClubId, activeClub, setActiveClubId } = useActiveClub({
    clubs,
    memberId: member.memberId,
  })

  function handleCopyInviteCode(clubId: string, code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code)
      setCopiedClubId(clubId)
      setTimeout(() => setCopiedClubId(null), 2000)
    }
  }

  async function handleEmptyInviteSubmit(e: React.FormEvent) {
    e.preventDefault()
    setCodeError(null)
    setCodeSubmitted(false)
    setEmptySuccessMessage(null)

    const parsed = inviteCodeSchema.safeParse({ code: inviteCode })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const errorKey = issue?.message ?? 'required'
      setCodeError(t(`lobby.joinModal.errors.${errorKey}`, { defaultValue: t('lobby.empty.codeError') }))
      return
    }

    setIsJoiningEmpty(true)
    try {
      const joined = await joinClub({ code: parsed.data.code }, member.token)
      await queryClient.invalidateQueries({ queryKey: ['memberClubs', member.token] })
      setActiveClubId(joined.id)
      setCodeSubmitted(true)
      setEmptySuccessMessage(t('lobby.empty.codeSuccess', { name: joined.name }))
      setInviteCode('')
    } catch (err: unknown) {
      if (err instanceof JoinClubApiException) {
        if (err.apiError.code === 'validation') {
          setCodeError(t('lobby.joinModal.errors.exact_six_digits'))
        } else if (err.apiError.code === 'unauthorized') {
          onSessionExpired?.()
        } else if (err.apiError.code === 'notFound') {
          setCodeError(t('lobby.joinModal.errors.not_found'))
        } else if (err.apiError.code === 'alreadyMember') {
          setCodeError(t('lobby.joinModal.errors.already_member'))
        } else if (err.apiError.code === 'expired') {
          setCodeError(t('lobby.joinModal.errors.expired'))
        } else if (err.apiError.code === 'rateLimited') {
          setCodeError(t('lobby.joinModal.errors.rate_limited'))
        } else {
          setCodeError(t('lobby.joinModal.errors.generic'))
        }
      } else {
        setCodeError(t('lobby.joinModal.errors.generic'))
      }
    } finally {
      setIsJoiningEmpty(false)
    }
  }

  function closeModal() {
    if (isCreating || isJoiningModal) return
    setModalType(null)
    setClubName('')
    setClubDescription('')
    setNameError(null)
    setFormError(null)
    setModalInviteCode('')
    setModalCodeError(null)
    setModalFormError(null)
  }

  async function handleCreateClubSubmit(e: React.FormEvent) {
    e.preventDefault()
    setNameError(null)
    setFormError(null)

    const parsed = createClubSchema.safeParse({
      name: clubName,
      description: clubDescription || undefined,
    })

    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const errorKey = issue?.message ?? 'required'
      setNameError(t(`lobby.createModal.errors.${errorKey}`, { defaultValue: errorKey }))
      return
    }

    setIsCreating(true)

    try {
      const created = await createClub(
        {
          name: parsed.data.name,
          description: parsed.data.description,
        },
        member.token,
      )

      await queryClient.invalidateQueries({ queryKey: ['memberClubs', member.token] })
      setActiveClubId(created.id)

      setModalType(null)
      setClubName('')
      setClubDescription('')
      setNameError(null)
      setFormError(null)
    } catch (err: unknown) {
      if (err instanceof CreateClubApiException) {
        if (err.apiError.code === 'validation') {
          setNameError(err.apiError.message ?? t('lobby.createModal.errors.required'))
        } else if (err.apiError.code === 'unauthorized') {
          onSessionExpired?.()
        } else {
          setFormError(t('lobby.createModal.apiError'))
        }
      } else {
        setFormError(t('lobby.createModal.apiError'))
      }
    } finally {
      setIsCreating(false)
    }
  }

  async function handleModalJoinSubmit(e: React.FormEvent) {
    e.preventDefault()
    setModalCodeError(null)
    setModalFormError(null)

    const parsed = inviteCodeSchema.safeParse({ code: modalInviteCode })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const errorKey = issue?.message ?? 'required'
      setModalCodeError(t(`lobby.joinModal.errors.${errorKey}`, { defaultValue: t('lobby.joinModal.errors.exact_six_digits') }))
      return
    }

    setIsJoiningModal(true)

    try {
      const joined = await joinClub({ code: parsed.data.code }, member.token)
      await queryClient.invalidateQueries({ queryKey: ['memberClubs', member.token] })
      setActiveClubId(joined.id)
      closeModal()
    } catch (err: unknown) {
      if (err instanceof JoinClubApiException) {
        if (err.apiError.code === 'validation') {
          setModalCodeError(t('lobby.joinModal.errors.exact_six_digits'))
        } else if (err.apiError.code === 'unauthorized') {
          onSessionExpired?.()
        } else if (err.apiError.code === 'notFound') {
          setModalFormError(t('lobby.joinModal.errors.not_found'))
        } else if (err.apiError.code === 'alreadyMember') {
          setModalFormError(t('lobby.joinModal.errors.already_member'))
        } else if (err.apiError.code === 'expired') {
          setModalFormError(t('lobby.joinModal.errors.expired'))
        } else if (err.apiError.code === 'rateLimited') {
          setModalFormError(t('lobby.joinModal.errors.rate_limited'))
        } else {
          setModalFormError(t('lobby.joinModal.errors.generic'))
        }
      } else {
        setModalFormError(t('lobby.joinModal.errors.generic'))
      }
    } finally {
      setIsJoiningModal(false)
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text">
      <AppHeader
        location={[
          { label: t('header.myClubs'), testId: 'header-lobby-crumb' },
          ...(clubs.length > 1
            ? [
                {
                  label: (
                    <ClubSwitcherDropdown
                      clubs={clubs}
                      activeClubId={activeClubId}
                      onSelectClub={setActiveClubId}
                      hideSingleIndicator={true}
                    />
                  ),
                },
              ]
            : []),
        ]}
        end={
          <UserMenu
            displayName={currentMember.displayName}
            email={currentMember.email}
            onLogout={onLogout}
            logoutTestId="header-logout-btn"
          />
        }
      />

      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        {/* Member Profile Overview Card */}
        <Card as="section" className="mb-8" aria-label="Member details">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="h-0.5 w-16 rounded-full bg-gradient-to-r from-aurora-primary to-aurora-secondary mb-3" />
              <h1 className="text-2xl font-bold tracking-tight text-aurora-text">
                {t('lobby.title')}
              </h1>
              <p className="mt-1 font-medium text-aurora-text">
                {t('lobby.welcome', {
                  name: currentMember.displayName || currentMember.email,
                  email: currentMember.email,
                })}
              </p>
            </div>

            {currentMember.displayName && (
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-primary/10 text-aurora-primary font-bold text-sm ring-1 ring-aurora-primary/20">
                  {currentMember.displayName
                    .split(' ')
                    .filter(Boolean)
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold text-aurora-text">{currentMember.displayName}</p>
                  <p className="text-xs text-aurora-text-muted">{currentMember.email}</p>
                </div>
              </div>
            )}
          </div>

          {/* First-time onboarding: Enter First Name & Surname */}
          {!currentMember.displayName && (
            <div data-testid="onboarding-name-prompt" className="mt-5 rounded-xl bg-aurora-elevated p-4 sm:p-5 ring-1 ring-aurora-border">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-aurora-text flex items-center gap-2">
                    <span>👋</span> {t('onboarding.title')}
                  </h2>
                  <p className="text-xs text-aurora-text-secondary mt-1">
                    {t('onboarding.subtitle')}
                  </p>
                </div>
              </div>

              {onboardingError && (
                <p className="mt-2 text-xs text-aurora-danger-bright font-medium">{onboardingError}</p>
              )}

              <form onSubmit={handleInlineSaveName} className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <input
                  type="text"
                  data-testid="onboarding-first-name"
                  placeholder={t('onboarding.firstName')}
                  value={onboardingFirstName}
                  onChange={(e) => setOnboardingFirstName(e.target.value)}
                  className="rounded-xl bg-aurora-surface px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border focus:ring-2 focus:ring-aurora-primary focus:outline-hidden"
                />
                <input
                  type="text"
                  data-testid="onboarding-last-name"
                  placeholder={t('onboarding.lastName')}
                  value={onboardingLastName}
                  onChange={(e) => setOnboardingLastName(e.target.value)}
                  className="rounded-xl bg-aurora-surface px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border focus:ring-2 focus:ring-aurora-primary focus:outline-hidden"
                />
                <Button
                  type="submit"
                  data-testid="onboarding-submit-btn"
                  disabled={isOnboardingSubmitting}
                  className="shrink-0"
                >
                  {isOnboardingSubmitting ? t('onboarding.submitting') : t('onboarding.submit')}
                </Button>
              </form>
            </div>
          )}
        </Card>

        {/* Active Club Workspace Banner */}
        {activeClub && clubs.length > 1 && (
          <Card
            as="section"
            data-testid="active-club-workspace"
            aria-label="Active Club Workspace"
            className="mb-8 border-l-4 border-l-aurora-primary text-aurora-text sm:p-8"
          >
            <div data-testid="active-workspace-banner" className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center space-x-2 text-xs font-semibold uppercase tracking-wider text-aurora-secondary">
                  <span className="h-2 w-2 rounded-full bg-aurora-success-bright" aria-hidden="true" />
                  <h2>{t('lobby.activeWorkspaceTitle')}</h2>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-aurora-text sm:text-3xl" data-testid="active-workspace-club-name">
                  {activeClub.name}
                </div>
                {activeClub.description ? (
                  <p className="mt-2 text-sm text-aurora-text-secondary max-w-2xl leading-relaxed">
                    {activeClub.description}
                  </p>
                ) : (
                  <p className="mt-2 text-sm italic text-aurora-text-muted">
                    {t('lobby.activeWorkspaceSubtitle')}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {activeClub.role && (
                  <Badge tone={activeClub.role === 'Club Admin' ? 'warning' : 'primary'}>{activeClub.role}</Badge>
                )}
                <Button data-testid="enter-active-dashboard-btn" onClick={() => onEnterDashboard?.(activeClub.id)}>
                  {t('lobby.enterDashboard')} →
                </Button>
              </div>
            </div>

            {activeClub.role === 'Club Admin' && activeClub.inviteCode && (
              <Card nested padding="sm" className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-medium text-aurora-text-secondary">
                  {t('lobby.inviteCodeBadge', { code: activeClub.inviteCode })}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="active-workspace-copy-code"
                  onClick={() => handleCopyInviteCode(activeClub.id, activeClub.inviteCode!)}
                >
                  {copiedClubId === activeClub.id ? t('lobby.inviteCodeCopied') : t('lobby.copyInviteCode')}
                </Button>
              </Card>
            )}
          </Card>
        )}

        {/* My Clubs Section */}
        <section className="space-y-6" aria-label="My Clubs">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-aurora-text">
              {t('lobby.myClubs')}
            </h2>
            <div className="flex items-center gap-3">
              <Badge>
                {clubs.length} {clubs.length === 1 ? 'club' : 'clubs'}
              </Badge>
              {clubs.length > 0 && (
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setModalType('join')}>
                    <svg className="h-3.5 w-3.5 text-aurora-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                    </svg>
                    {t('lobby.joinClub')}
                  </Button>
                  <Button size="sm" onClick={() => setModalType('create')}>
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                    </svg>
                    {t('lobby.createNewClub')}
                  </Button>
                </div>
              )}
            </div>
          </div>

          {isLoading ? (
            <div data-testid="lobby-skeleton-grid" aria-busy="true" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse">
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-3/5 rounded-lg bg-aurora-elevated" />
                    <div className="h-5 w-16 rounded-full bg-aurora-elevated" />
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="h-3.5 w-full rounded-md bg-aurora-elevated" />
                    <div className="h-3.5 w-4/5 rounded-md bg-aurora-elevated" />
                  </div>
                  <div className="mt-6 flex items-center justify-between pt-4 border-t border-aurora-border/50">
                    <div className="h-4 w-16 rounded-md bg-aurora-elevated" />
                    <div className="h-8 w-28 rounded-xl bg-aurora-elevated" />
                  </div>
                </Card>
              ))}
            </div>
          ) : clubs.length === 0 ? (
            /* INC-10: Empty Lobby State with Clear Calls-to-Action */
            <Card data-testid="lobby-empty-state" padding="none" className="p-8 sm:p-12">
              <div className="mx-auto max-w-2xl text-center">
                {/* Visual Badge / Icon */}
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-aurora-primary/10 text-aurora-primary ring-1 ring-aurora-primary/20">
                  <svg
                    className="h-8 w-8"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="1.5"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.199l-.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z"
                    />
                  </svg>
                </div>

                <div className="mt-4">
                  <Badge>{t('lobby.empty.badge')}</Badge>
                </div>

                <h3 className="mt-3 text-2xl font-bold tracking-tight text-aurora-text">
                  {t('lobby.empty.title')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-aurora-text-secondary sm:text-base">
                  {t('lobby.empty.description')}
                </p>

                {/* Primary & Secondary Action CTAs */}
                <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                  <Button size="lg" onClick={() => setModalType('explore')}>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    {t('lobby.empty.exploreCta')}
                  </Button>

                  <Button variant="secondary" size="lg" onClick={() => setModalType('create')}>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                    </svg>
                    {t('lobby.empty.createCta')}
                  </Button>
                </div>

                {/* Tertiary CTA: Join With Invite Code */}
                <Card nested className="mt-8">
                  <h4 className="text-sm font-semibold text-aurora-text">
                    {t('lobby.empty.codeCta')}
                  </h4>
                  <form onSubmit={handleEmptyInviteSubmit} className="mt-3 flex flex-col items-center justify-center gap-2 sm:flex-row">
                    <input
                      type="text"
                      id="invite-code"
                      value={inviteCode}
                      maxLength={6}
                      disabled={isJoiningEmpty}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
                        setInviteCode(digits)
                        if (codeError) setCodeError(null)
                      }}
                      onPaste={(e) => {
                        e.preventDefault()
                        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
                        setInviteCode(pasted)
                        if (codeError) setCodeError(null)
                      }}
                      placeholder={t('lobby.empty.codePlaceholder')}
                      aria-label={t('lobby.empty.codeCta')}
                      className="w-full max-w-xs rounded-xl border border-aurora-border bg-aurora-bg px-3.5 py-2 text-center text-sm font-mono tracking-widest text-aurora-text placeholder:font-sans placeholder:tracking-normal placeholder:text-aurora-text-muted focus:border-aurora-primary focus:outline-none focus:ring-2 focus:ring-aurora-primary/30 disabled:opacity-50"
                    />
                    <Button type="submit" loading={isJoiningEmpty} className="w-full sm:w-auto">
                      {isJoiningEmpty ? t('lobby.joinModal.submitting') : t('lobby.empty.codeSubmit')}
                    </Button>
                  </form>

                  {codeError && (
                    <p role="alert" className="mt-2 text-xs font-medium text-aurora-danger-bright">
                      {codeError}
                    </p>
                  )}

                  {codeSubmitted && emptySuccessMessage && (
                    <div role="status" className="mt-3 rounded-xl bg-aurora-success/10 px-3 py-2 text-xs font-medium text-aurora-success-bright ring-1 ring-aurora-success/20">
                      {emptySuccessMessage}
                    </div>
                  )}
                </Card>
              </div>

              {/* 3-Step Guided Walkthrough */}
              <div className="mt-12 border-t border-aurora-border/60 pt-8">
                <h4 className="text-center text-xs font-semibold tracking-wider text-aurora-text-muted uppercase">
                  {t('lobby.empty.stepsTitle')}
                </h4>

                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
                  {([1, 2, 3] as const).map((step) => (
                    <div key={step} className="rounded-xl bg-aurora-elevated/40 p-4 ring-1 ring-aurora-border/60">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-aurora-primary/10 text-xs font-bold text-aurora-primary ring-1 ring-aurora-primary/20">
                        {step}
                      </span>
                      <h5 className="mt-3 text-sm font-semibold text-aurora-text">{t(`lobby.empty.step${step}Title`)}</h5>
                      <p className="mt-1 text-xs leading-relaxed text-aurora-text-secondary">{t(`lobby.empty.step${step}Desc`)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          ) : (
            /* Active Clubs Grid */
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {clubs.map((club) => {
                const isActive = club.id === activeClubId
                return (
                  <Card
                    as="article"
                    key={club.id}
                    interactive
                    selected={isActive}
                    data-testid={`club-card-${club.id}`}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2 truncate pr-2">
                        <h3 className="font-semibold text-aurora-text truncate">{club.name}</h3>
                        {isActive && (
                          <Badge tone="success" size="sm">
                            {t('lobby.currentlyActive')}
                          </Badge>
                        )}
                      </div>
                      {club.role && (
                        <Badge tone={club.role === 'Club Admin' ? 'warning' : 'primary'}>{club.role}</Badge>
                      )}
                    </div>
                    {club.description && (
                      <p className="mt-2 text-sm text-aurora-text-secondary line-clamp-2">
                        {club.description}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-aurora-border/60">
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          data-testid={`enter-dashboard-${club.id}`}
                          onClick={() => {
                            setActiveClubId(club.id)
                            onEnterDashboard?.(club.id)
                          }}
                        >
                          {t('lobby.enterDashboard')} →
                        </Button>
                        {!isActive ? (
                          <button
                            type="button"
                            data-testid={`switch-club-${club.id}`}
                            onClick={() => setActiveClubId(club.id)}
                            className="inline-flex items-center text-xs font-medium text-aurora-text-secondary hover:text-aurora-primary cursor-pointer transition-colors"
                          >
                            {t('lobby.switchToClub')} →
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-aurora-text-muted">
                            {t('lobby.activeWorkspaceTitle')}
                          </span>
                        )}
                      </div>
                      {club.role === 'Club Admin' && club.inviteCode && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleCopyInviteCode(club.id, club.inviteCode!)}
                        >
                          {copiedClubId === club.id ? t('lobby.inviteCodeCopied') : t('lobby.copyInviteCode')}
                        </Button>
                      )}
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Explore Dialog Modal */}
      {modalType === 'explore' && (
        <Modal onClose={closeModal} labelledBy="explore-dialog-title" panelClassName="text-aurora-text">
          <h3 id="explore-dialog-title" className="text-lg font-bold tracking-tight text-aurora-text">
            {t('lobby.empty.dialogExploreTitle')}
          </h3>
          <p className="mt-2 text-sm text-aurora-text-secondary leading-relaxed">
            {t('lobby.empty.dialogExploreMessage')}
          </p>
          <div className="mt-6 flex justify-end">
            <Button size="lg" onClick={closeModal}>
              {t('lobby.empty.dialogClose')}
            </Button>
          </div>
        </Modal>
      )}

      {/* Create New Club Modal */}
      {modalType === 'create' && (
        <Modal
          onClose={isCreating ? undefined : closeModal}
          labelledBy="create-club-title"
          size="lg"
          panelClassName="text-aurora-text sm:p-8"
        >
            <div className="flex items-start justify-between">
              <div>
                <h3 id="create-club-title" className="text-xl font-bold tracking-tight text-aurora-text">
                  {t('lobby.createModal.title')}
                </h3>
                <p className="mt-1 text-sm text-aurora-text-secondary">
                  {t('lobby.createModal.subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isCreating}
                aria-label="Close"
                className="rounded-lg p-1.5 text-aurora-text-muted hover:bg-aurora-elevated hover:text-aurora-text disabled:opacity-50 cursor-pointer transition-colors"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateClubSubmit} className="mt-6 space-y-4">
              {formError && (
                <div role="alert" className="rounded-xl bg-aurora-danger/10 p-3.5 text-sm text-aurora-danger-bright ring-1 ring-aurora-danger/20">
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="club-name" className="block text-sm font-medium text-aurora-text">
                  {t('lobby.createModal.nameLabel')} <span className="text-aurora-danger-bright">*</span>
                </label>
                <input
                  type="text"
                  id="club-name"
                  value={clubName}
                  onChange={(e) => {
                    setClubName(e.target.value)
                    if (nameError) setNameError(null)
                  }}
                  disabled={isCreating}
                  placeholder={t('lobby.createModal.namePlaceholder')}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'club-name-error' : undefined}
                  className="mt-1.5 block w-full rounded-xl border border-aurora-border bg-aurora-bg px-3.5 py-2.5 text-sm text-aurora-text placeholder:text-aurora-text-muted focus:border-aurora-primary focus:outline-none focus:ring-2 focus:ring-aurora-primary/30 disabled:opacity-50"
                />
                {nameError && (
                  <p id="club-name-error" role="alert" className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
                    {nameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="club-description" className="block text-sm font-medium text-aurora-text">
                  {t('lobby.createModal.descLabel')}
                </label>
                <textarea
                  id="club-description"
                  rows={3}
                  value={clubDescription}
                  onChange={(e) => setClubDescription(e.target.value)}
                  disabled={isCreating}
                  placeholder={t('lobby.createModal.descPlaceholder')}
                  className="mt-1.5 block w-full rounded-xl border border-aurora-border bg-aurora-bg px-3.5 py-2.5 text-sm text-aurora-text placeholder:text-aurora-text-muted focus:border-aurora-primary focus:outline-none focus:ring-2 focus:ring-aurora-primary/30 disabled:opacity-50"
                />
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="subtle" size="lg" onClick={closeModal} disabled={isCreating}>
                  {t('lobby.createModal.cancel')}
                </Button>
                <Button type="submit" size="lg" loading={isCreating}>
                  {isCreating ? t('lobby.createModal.submitting') : t('lobby.createModal.submit')}
                </Button>
              </div>
            </form>
        </Modal>
      )}

      {/* Join Club Modal */}
      {modalType === 'join' && (
        <Modal
          onClose={isJoiningModal ? undefined : closeModal}
          labelledBy="join-club-title"
          panelClassName="text-aurora-text sm:p-8"
        >
            <div className="flex items-start justify-between">
              <div>
                <h3 id="join-club-title" className="text-xl font-bold tracking-tight text-aurora-text">
                  {t('lobby.joinModal.title')}
                </h3>
                <p className="mt-1 text-sm text-aurora-text-secondary">
                  {t('lobby.joinModal.subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isJoiningModal}
                aria-label="Close"
                className="rounded-lg p-1.5 text-aurora-text-muted hover:bg-aurora-elevated hover:text-aurora-text disabled:opacity-50 cursor-pointer transition-colors"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleModalJoinSubmit} className="mt-6 space-y-4">
              {modalFormError && (
                <div role="alert" className="rounded-xl bg-aurora-danger/10 p-3.5 text-sm text-aurora-danger-bright ring-1 ring-aurora-danger/20">
                  {modalFormError}
                </div>
              )}

              <div>
                <label htmlFor="modal-invite-code" className="block text-sm font-medium text-aurora-text">
                  {t('lobby.joinModal.codeLabel')} <span className="text-aurora-danger-bright">*</span>
                </label>
                <input
                  type="text"
                  id="modal-invite-code"
                  value={modalInviteCode}
                  maxLength={6}
                  disabled={isJoiningModal}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
                    setModalInviteCode(digits)
                    if (modalCodeError) setModalCodeError(null)
                  }}
                  onPaste={(e) => {
                    e.preventDefault()
                    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
                    setModalInviteCode(pasted)
                    if (modalCodeError) setModalCodeError(null)
                  }}
                  placeholder={t('lobby.joinModal.codePlaceholder')}
                  aria-invalid={Boolean(modalCodeError)}
                  aria-describedby={modalCodeError ? 'modal-code-error' : undefined}
                  className="mt-1.5 block w-full rounded-xl border border-aurora-border bg-aurora-bg px-3.5 py-2.5 text-center text-lg font-mono tracking-widest text-aurora-text placeholder:font-sans placeholder:tracking-normal placeholder:text-aurora-text-muted focus:border-aurora-primary focus:outline-none focus:ring-2 focus:ring-aurora-primary/30 disabled:opacity-50"
                />
                {modalCodeError && (
                  <p id="modal-code-error" role="alert" className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
                    {modalCodeError}
                  </p>
                )}
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="subtle" size="lg" onClick={closeModal} disabled={isJoiningModal}>
                  {t('lobby.joinModal.cancel')}
                </Button>
                <Button type="submit" size="lg" loading={isJoiningModal}>
                  {isJoiningModal ? t('lobby.joinModal.submitting') : t('lobby.joinModal.submit')}
                </Button>
              </div>
            </form>
        </Modal>
      )}

      {/* Bottom-left Connected status indicator */}
      <SiteFooter variant="app" />

      <div
        data-testid="lobby-connected-status"
        className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full bg-aurora-surface/90 px-3 py-1.5 text-xs font-medium text-aurora-text ring-1 ring-aurora-border shadow-md backdrop-blur-md select-none"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-aurora-success-bright opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-aurora-success" />
        </span>
        <span className="text-aurora-text-secondary">{t('lobby.connected', 'Connected')}</span>
      </div>
    </main>
  )
}
