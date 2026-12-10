import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import Button from './ui/Button'
import { AccountChangeError, changeMemberEmail, changeMemberPassword, updateMemberProfile } from '../lib/api'
import type { AuthenticatedMember } from '../pages/LobbyPage'
import { emailSchema, nameSchema, passwordSchema, type EmailInput, type NameInput, type PasswordInput } from '../schemas/account'

const INPUT_BASE =
  'block w-full rounded-xl border bg-aurora-bg px-3.5 py-2.5 text-sm text-aurora-text placeholder:text-aurora-text-muted focus:outline-none focus:ring-2'
const INPUT_OK = 'border-aurora-border focus:border-aurora-primary focus:ring-aurora-primary/20'
const INPUT_ERROR = 'border-aurora-danger/80 focus:border-aurora-danger focus:ring-aurora-danger/20'

type Result = { ok: true; message: string } | { ok: false; message: string } | null

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

function Field({ label, error, hint, id: givenId, ...input }: FieldProps) {
  const generated = useId()
  const id = givenId ?? generated
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-aurora-text">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${INPUT_BASE} mt-1.5 ${error ? INPUT_ERROR : INPUT_OK}`}
        {...input}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-aurora-text-secondary">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-aurora-danger-bright">
          {error}
        </p>
      )}
    </div>
  )
}

function FormBlock({ title, hint, result, testId, children }: { title: string; hint?: string; result: Result; testId: string; children: ReactNode }) {
  return (
    <div className="border-t border-aurora-border pt-5 first:border-t-0 first:pt-0" data-testid={testId}>
      <h3 className="text-sm font-semibold text-aurora-text">{title}</h3>
      {hint && <p className="mt-0.5 text-sm text-aurora-text-secondary">{hint}</p>}
      <div className="mt-3">{children}</div>
      <div aria-live="polite">
        {result && (
          <p
            role={result.ok ? 'status' : 'alert'}
            data-testid={`${testId}-${result.ok ? 'success' : 'error'}`}
            className={`mt-3 text-sm ${result.ok ? 'text-aurora-success-bright' : 'text-aurora-danger-bright'}`}
          >
            {result.message}
          </p>
        )}
      </div>
    </div>
  )
}

interface AccountSettingsProps {
  member: AuthenticatedMember
  /** Called with the updated member (and new token) after a name or email change. */
  onMemberUpdated: (member: AuthenticatedMember) => void
}

/** Profile & account (INC-59): change the display name, e-mail address and password. */
export default function AccountSettings({ member, onMemberUpdated }: AccountSettingsProps) {
  const { t } = useTranslation()
  const fieldError = (code?: string) => (code ? t(`settings.account.errors.${code}`) : undefined)

  function failure(error: unknown): Result {
    if (error instanceof AccountChangeError && ['wrong_password', 'email_taken', 'network'].includes(error.code)) {
      return { ok: false, message: t(`settings.account.errors.${error.code}`) }
    }
    const detail = error instanceof Error ? error.message : String(error)
    return { ok: false, message: t('settings.account.errors.generic', { detail }) }
  }

  // Name
  const [nameResult, setNameResult] = useState<Result>(null)
  const nameForm = useForm<NameInput>({ resolver: zodResolver(nameSchema), defaultValues: { displayName: member.displayName ?? '' } })
  const saveName = nameForm.handleSubmit(async ({ displayName }) => {
    setNameResult(null)
    try {
      const updated = await updateMemberProfile(member.token ?? '', { displayName })
      onMemberUpdated({ ...member, displayName: updated.displayName, token: updated.token || member.token })
      nameForm.reset({ displayName: updated.displayName ?? displayName })
      setNameResult({ ok: true, message: t('settings.account.nameSaved') })
    } catch (error) {
      setNameResult(failure(error))
    }
  })

  // E-mail
  const [emailResult, setEmailResult] = useState<Result>(null)
  const emailForm = useForm<EmailInput>({ resolver: zodResolver(emailSchema), defaultValues: { newEmail: '', currentPassword: '' } })
  const saveEmail = emailForm.handleSubmit(async ({ newEmail, currentPassword }) => {
    setEmailResult(null)
    try {
      const updated = await changeMemberEmail(member.token ?? '', currentPassword, newEmail)
      onMemberUpdated({ ...member, email: updated.email, token: updated.token || member.token })
      emailForm.reset({ newEmail: '', currentPassword: '' })
      setEmailResult({ ok: true, message: t('settings.account.emailSaved') })
    } catch (error) {
      if (error instanceof AccountChangeError && error.code === 'wrong_password') emailForm.resetField('currentPassword')
      setEmailResult(failure(error))
    }
  })

  // Password
  const [passwordResult, setPasswordResult] = useState<Result>(null)
  const passwordForm = useForm<PasswordInput>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })
  const savePassword = passwordForm.handleSubmit(async ({ currentPassword, newPassword }) => {
    setPasswordResult(null)
    try {
      await changeMemberPassword(member.token ?? '', currentPassword, newPassword)
      passwordForm.reset()
      setPasswordResult({ ok: true, message: t('settings.account.passwordSaved') })
    } catch (error) {
      if (error instanceof AccountChangeError && error.code === 'wrong_password') passwordForm.resetField('currentPassword')
      setPasswordResult(failure(error))
    }
  })

  return (
    <div className="space-y-5">
      <FormBlock title={t('settings.account.nameTitle')} hint={t('settings.account.nameHint')} result={nameResult} testId="account-name">
        <form noValidate onSubmit={(e) => void saveName(e)} className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <Field
              label={t('settings.account.nameLabel')}
              autoComplete="name"
              maxLength={120}
              error={fieldError(nameForm.formState.errors.displayName?.message)}
              {...nameForm.register('displayName')}
            />
          </div>
          <Button type="submit" loading={nameForm.formState.isSubmitting} className="self-start sm:mt-7" data-testid="account-name-save">
            {t('settings.account.saveName')}
          </Button>
        </form>
      </FormBlock>

      <FormBlock
        title={t('settings.account.emailTitle')}
        hint={t('settings.account.emailCurrent', { email: member.email })}
        result={emailResult}
        testId="account-email"
      >
        <form noValidate onSubmit={(e) => void saveEmail(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            type="email"
            label={t('settings.account.newEmail')}
            autoComplete="email"
            error={fieldError(emailForm.formState.errors.newEmail?.message)}
            {...emailForm.register('newEmail')}
          />
          <Field
            type="password"
            label={t('settings.account.currentPassword')}
            autoComplete="current-password"
            error={fieldError(emailForm.formState.errors.currentPassword?.message)}
            {...emailForm.register('currentPassword')}
          />
          <div className="sm:col-span-2">
            <Button type="submit" loading={emailForm.formState.isSubmitting} data-testid="account-email-save">
              {t('settings.account.saveEmail')}
            </Button>
          </div>
        </form>
      </FormBlock>

      <FormBlock title={t('settings.account.passwordTitle')} result={passwordResult} testId="account-password">
        <form noValidate onSubmit={(e) => void savePassword(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 sm:max-w-[calc(50%-0.375rem)]">
            <Field
              type="password"
              label={t('settings.account.currentPassword')}
              autoComplete="current-password"
              error={fieldError(passwordForm.formState.errors.currentPassword?.message)}
              {...passwordForm.register('currentPassword')}
            />
          </div>
          <Field
            type="password"
            label={t('settings.account.newPassword')}
            autoComplete="new-password"
            hint={t('settings.account.passwordHint')}
            error={fieldError(passwordForm.formState.errors.newPassword?.message)}
            {...passwordForm.register('newPassword')}
          />
          <Field
            type="password"
            label={t('settings.account.confirmPassword')}
            autoComplete="new-password"
            error={fieldError(passwordForm.formState.errors.confirmPassword?.message)}
            {...passwordForm.register('confirmPassword')}
          />
          <div className="sm:col-span-2">
            <Button type="submit" loading={passwordForm.formState.isSubmitting} data-testid="account-password-save">
              {t('settings.account.savePassword')}
            </Button>
          </div>
        </form>
      </FormBlock>
    </div>
  )
}
