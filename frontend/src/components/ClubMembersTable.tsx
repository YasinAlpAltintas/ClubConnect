import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ClubMemberDto } from '../lib/api'
import { Badge, Button, Card, Modal } from './ui'

/** Small outline icon used in the row action buttons. */
function RowIcon({ d }: { d: string }) {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
    </svg>
  )
}

export interface ClubMembersTableProps {
  members: ClubMemberDto[]
  isLoading?: boolean
  isError?: boolean
  errorMessage?: string
  onRetry?: () => void
  isClubAdmin?: boolean
  currentMemberId?: string
  onPromoteMember?: (memberId: string) => Promise<void> | void
  isPromotingMemberId?: string | null
  onRemoveMember?: (memberId: string) => Promise<void> | void
  isRemovingMemberId?: string | null
  onDemoteMember?: (memberId: string) => Promise<void> | void
  isDemotingMemberId?: string | null
}

export default function ClubMembersTable({
  members,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  isClubAdmin = false,
  currentMemberId,
  onPromoteMember,
  isPromotingMemberId = null,
  onRemoveMember,
  isRemovingMemberId = null,
  onDemoteMember,
  isDemotingMemberId = null,
}: ClubMembersTableProps) {
  const { t, i18n } = useTranslation()
  const [memberPendingRemoval, setMemberPendingRemoval] = useState<ClubMemberDto | null>(null)
  const [memberPendingDemotion, setMemberPendingDemotion] = useState<ClubMemberDto | null>(null)

  /** A row's actions are disabled while any action runs for that member. */
  const isRowBusy = (memberId: string) =>
    isPromotingMemberId === memberId || isDemotingMemberId === memberId || isRemovingMemberId === memberId

  function formatDate(isoString: string): string {
    if (!isoString) return ''
    try {
      const date = new Date(isoString)
      const locale = i18n.language === 'nl-BE' ? 'nl-BE' : 'en-US'
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(date)
    } catch {
      return isoString
    }
  }

  if (isLoading) {
    return (
      <Card data-testid="members-loading" className="w-full overflow-hidden">
        <div className="space-y-4">
          <div className="h-6 w-1/4 animate-pulse rounded-md bg-aurora-elevated" />
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="flex items-center justify-between border-b border-aurora-border/50 py-3"
              >
                <div className="flex items-center space-x-3">
                  <div className="h-9 w-9 animate-pulse rounded-full bg-aurora-elevated" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-32 animate-pulse rounded-sm bg-aurora-elevated" />
                    <div className="h-3 w-44 animate-pulse rounded-sm bg-aurora-elevated" />
                  </div>
                </div>
                <div className="h-6 w-20 animate-pulse rounded-full bg-aurora-elevated" />
              </div>
            ))}
          </div>
        </div>
      </Card>
    )
  }

  if (isError) {
    return (
      <Card data-testid="members-error" padding="none" className="flex flex-col items-center justify-center p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-aurora-danger/10 text-aurora-danger-bright">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h3 className="mt-4 text-base font-semibold text-aurora-text">
          {t('members.errorTitle', 'Unable to load members')}
        </h3>
        <p className="mt-1 text-sm text-aurora-text-secondary">
          {errorMessage || t('members.errorMessage', 'Failed to retrieve member list for this club.')}
        </p>
        {onRetry && (
          <Button data-testid="members-retry-btn" onClick={onRetry} className="mt-5">
            {t('common.retry', 'Retry')}
          </Button>
        )}
      </Card>
    )
  }

  if (members.length === 0) {
    return (
      <Card data-testid="members-empty" padding="none" className="flex flex-col items-center justify-center p-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-aurora-elevated text-aurora-text-muted">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        </div>
        <h3 className="mt-4 text-base font-semibold text-aurora-text">
          {t('members.emptyTitle', 'No members yet')}
        </h3>
        <p className="mt-1 text-sm text-aurora-text-secondary">
          {t('members.emptyDesc', 'No active members were found in this club workspace.')}
        </p>
      </Card>
    )
  }

  return (
    <Card padding="none" className="w-full overflow-hidden">
      <div className="overflow-x-auto">
        <table data-testid="club-members-table" className="min-w-full divide-y divide-aurora-border">
          <caption className="sr-only">{t('members.tableCaption', 'Club members list')}</caption>
          <thead className="bg-aurora-elevated/70">
            <tr>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-aurora-text-muted"
              >
                {t('members.columns.name', 'Name')}
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-aurora-text-muted"
              >
                {t('members.columns.email', 'Email')}
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-aurora-text-muted"
              >
                {t('members.columns.role', 'Role')}
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-aurora-text-muted"
              >
                {t('members.columns.joined', 'Joined')}
              </th>
              {isClubAdmin && (onPromoteMember || onDemoteMember || onRemoveMember) && (
                <th
                  scope="col"
                  className="px-6 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-aurora-text-muted"
                >
                  {t('members.columns.actions', 'Actions')}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-aurora-border/60 bg-aurora-surface">
            {members.map((member, index) => {
              const displayName = member.displayName?.trim() || member.email
              const initial = displayName[0]?.toUpperCase() || 'M'

              return (
                <tr
                  key={member.memberId}
                  data-testid={`member-row-${member.memberId}`}
                  className="animate-list-item transition-colors hover:bg-aurora-elevated/40"
                  style={{ '--i': index } as React.CSSProperties}
                >
                  <td className="whitespace-nowrap px-6 py-4">
                    <div className="flex items-center space-x-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aurora-primary/10 font-semibold text-aurora-muted ring-1 ring-aurora-primary/20"
                        aria-hidden="true"
                      >
                        {initial}
                      </div>
                      <div className="font-medium text-aurora-text" data-testid={`member-name-${member.memberId}`}>
                        {member.displayName || member.email}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4">
                    <span
                      className="text-xs text-aurora-text-secondary font-mono"
                      data-testid={`member-email-${member.memberId}`}
                    >
                      {member.email}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4">
                    <Badge
                      data-testid={`member-role-${member.memberId}`}
                      tone={member.role === 'Club Admin' ? 'warning' : 'primary'}
                    >
                      {member.role === 'Club Admin' ? t('dashboard.roleAdmin') : t('dashboard.roleMember')}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-xs text-aurora-text-muted">
                    <span data-testid={`member-joined-${member.memberId}`}>
                      {formatDate(member.joinedAtUtc)}
                    </span>
                  </td>
                  {isClubAdmin && (onPromoteMember || onDemoteMember || onRemoveMember) && (
                    <td className="whitespace-nowrap px-6 py-4 text-right text-xs">
                      <div className="flex items-center justify-end space-x-2">
                        {currentMemberId && member.memberId === currentMemberId ? (
                          <span
                            data-testid={`current-user-tag-${member.memberId}`}
                            className="text-xs text-aurora-text-muted italic"
                          >
                            {t('members.actions.you', 'You')}
                          </span>
                        ) : (
                          <>
                            {onPromoteMember && member.role === 'Club Member' && (
                              <Button
                                variant="primary-soft"
                                size="sm"
                                data-testid={`promote-member-${member.memberId}`}
                                disabled={isRowBusy(member.memberId)}
                                loading={isPromotingMemberId === member.memberId}
                                onClick={() => void onPromoteMember(member.memberId)}
                                aria-label={t('members.actions.promoteAria', { name: displayName })}
                              >
                                {isPromotingMemberId !== member.memberId && <RowIcon d="M5 10l7-7m0 0l7 7m-7-7v18" />}
                                <span>
                                  {isPromotingMemberId === member.memberId
                                    ? t('members.actions.promoting', 'Promoting…')
                                    : t('members.actions.promote', 'Make Admin')}
                                </span>
                              </Button>
                            )}
                            {onDemoteMember && member.role === 'Club Admin' && (
                              <Button
                                variant="warning-soft"
                                size="sm"
                                data-testid={`demote-member-${member.memberId}`}
                                disabled={isRowBusy(member.memberId)}
                                loading={isDemotingMemberId === member.memberId}
                                onClick={() => setMemberPendingDemotion(member)}
                                aria-label={t('members.actions.demoteAria', { name: displayName })}
                              >
                                {isDemotingMemberId !== member.memberId && <RowIcon d="M19 14l-7 7m0 0l-7-7m7 7V3" />}
                                <span>
                                  {isDemotingMemberId === member.memberId
                                    ? t('members.actions.demoting', 'Demoting…')
                                    : t('members.actions.demote', 'Demote')}
                                </span>
                              </Button>
                            )}
                            {onRemoveMember && (
                              <Button
                                variant="danger-soft"
                                size="sm"
                                data-testid={`remove-member-${member.memberId}`}
                                disabled={isRowBusy(member.memberId)}
                                loading={isRemovingMemberId === member.memberId}
                                onClick={() => setMemberPendingRemoval(member)}
                                aria-label={t('members.actions.removeAria', { name: displayName })}
                              >
                                {isRemovingMemberId !== member.memberId && (
                                  <RowIcon d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                )}
                                <span>
                                  {isRemovingMemberId === member.memberId
                                    ? t('members.actions.removing', 'Removing…')
                                    : t('members.actions.remove', 'Remove')}
                                </span>
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {memberPendingRemoval && (
        <Modal
          labelledBy="remove-modal-title"
          data-testid="remove-member-modal"
          onClose={() => setMemberPendingRemoval(null)}
        >
            <div className="flex items-center space-x-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-aurora-danger/10 text-aurora-danger-bright ring-1 ring-aurora-danger/20">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 id="remove-modal-title" className="text-lg font-bold text-aurora-text">
                {t('members.removeModal.title', 'Remove Member')}
              </h3>
            </div>
            <p className="mt-3 text-sm text-aurora-text-secondary leading-relaxed">
              {t(
                'members.removeModal.description',
                'Are you sure you want to remove this member from the club? They will immediately lose access to all club data and dashboards.',
                {
                  name: memberPendingRemoval.displayName?.trim() || memberPendingRemoval.email,
                }
              )}
            </p>
            <div className="mt-6 flex justify-end space-x-3">
              <Button
                variant="secondary"
                data-testid="cancel-remove-member-btn"
                onClick={() => setMemberPendingRemoval(null)}
              >
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button
                variant="danger"
                data-testid="confirm-remove-member-btn"
                disabled={isRemovingMemberId === memberPendingRemoval.memberId}
                onClick={async () => {
                  const idToRemove = memberPendingRemoval.memberId
                  setMemberPendingRemoval(null)
                  if (onRemoveMember) {
                    await onRemoveMember(idToRemove)
                  }
                }}
              >
                {t('members.actions.confirmRemove', 'Remove Member')}
              </Button>
            </div>
        </Modal>
      )}

      {memberPendingDemotion && (
        <Modal
          labelledBy="demote-modal-title"
          data-testid="demote-member-modal"
          onClose={() => setMemberPendingDemotion(null)}
        >
            <div className="flex items-center space-x-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-aurora-warning/10 text-aurora-warning-bright ring-1 ring-aurora-warning/20">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 id="demote-modal-title" className="text-lg font-bold text-aurora-text">
                {t('members.demoteModal.title', 'Demote Administrator')}
              </h3>
            </div>
            <p className="mt-3 text-sm text-aurora-text-secondary leading-relaxed">
              {t(
                'members.demoteModal.description',
                'Are you sure you want to demote this administrator to a standard Club Member? They will lose administrative privileges for this club.',
                {
                  name: memberPendingDemotion.displayName?.trim() || memberPendingDemotion.email,
                }
              )}
            </p>
            <div className="mt-6 flex justify-end space-x-3">
              <Button
                variant="secondary"
                data-testid="cancel-demote-member-btn"
                onClick={() => setMemberPendingDemotion(null)}
              >
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button
                variant="warning"
                data-testid="confirm-demote-member-btn"
                disabled={isDemotingMemberId === memberPendingDemotion.memberId}
                onClick={async () => {
                  const idToDemote = memberPendingDemotion.memberId
                  setMemberPendingDemotion(null)
                  if (onDemoteMember) {
                    await onDemoteMember(idToDemote)
                  }
                }}
              >
                {t('members.actions.confirmDemote', 'Demote to Member')}
              </Button>
            </div>
        </Modal>
      )}
    </Card>
  )
}
