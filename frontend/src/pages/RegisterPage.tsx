import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Logo } from '../components/ui'
import { RegisterBenefits } from '../components/AuthSidePanel'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { displayNameOf, registerSchema, type RegisterInput } from '../schemas/register'
import { registerMember, checkEmailExists, type RegisterSuccessResponse } from '../lib/api'
import { apiErrorToKey } from '../lib/mapApiError'
import ThemeToggle from '../components/ThemeToggle'
import SiteFooter from '../components/SiteFooter'
import LanguageToggle from '../components/LanguageToggle'

type FieldError = 'email' | 'password' | null

const INPUT_BASE =
  'block w-full rounded-xl border bg-aurora-bg px-3.5 py-2.5 text-sm text-aurora-text placeholder:text-aurora-text-muted focus:outline-none focus:ring-2'
const INPUT_OK = 'border-aurora-border focus:border-aurora-primary focus:ring-aurora-primary/20'
const INPUT_ERROR = 'border-aurora-danger/80 focus:border-aurora-danger focus:ring-aurora-danger/20'

export interface RegisterPageProps {
  onNavigateToLogin?: () => void
}

export default function RegisterPage({ onNavigateToLogin }: RegisterPageProps = {}) {
  const { t } = useTranslation()
  useDocumentTitle(t('register.documentTitle'))
  const [serverError, setServerError] = useState<{ key: string; status?: number } | null>(null)
  const [fieldError, setFieldError] = useState<FieldError>(null)
  const [emailConflict, setEmailConflict] = useState(false)
  const [success, setSuccess] = useState<RegisterSuccessResponse | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: { firstName: '', lastName: '', email: '', password: '', acceptPrivacy: false },
  })

  const mutation = useMutation({
    mutationFn: (input: RegisterInput) =>
      registerMember({ email: input.email, password: input.password, displayName: displayNameOf(input) }),
  })

  async function handleEmailBlur() {
    const emailVal = getValues('email')
    if (emailVal && registerSchema.shape.email.safeParse(emailVal).success) {
      const exists = await checkEmailExists(emailVal)
      if (exists) {
        setEmailConflict(true)
        setFieldError('email')
      } else if (emailConflict) {
        setEmailConflict(false)
        if (fieldError === 'email') setFieldError(null)
      }
    }
  }

  function onSubmit(data: RegisterInput) {
    setServerError(null)
    setFieldError(null)
    setEmailConflict(false)
    mutation.mutate(data, {
      onSuccess: (result) => {
        setSuccess(result)
      },
      onError: (error) => {
        const resolved = apiErrorToKey(error)
        setServerError(resolved)
        if (resolved.key === 'conflict') {
          setEmailConflict(true)
          setFieldError('email')
        } else if (resolved.key === 'invalid_email') {
          setFieldError('email')
        } else if (resolved.key === 'invalid_password') {
          setFieldError('password')
        }
      },
    })
  }

  if (success) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 bg-aurora-bg text-aurora-text">
        <section
          className="w-full max-w-md rounded-2xl bg-aurora-surface p-8 text-center shadow-xl ring-1 ring-aurora-border"
          aria-live="polite"
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-success/10 text-aurora-success-bright ring-1 ring-aurora-success/20">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-aurora-text">
            {t('success.title')}
          </h1>
          <p className="mt-3 text-sm text-aurora-text-secondary leading-relaxed">
            {t('success.message', { email: success.email })}
          </p>
          {onNavigateToLogin && (
            <div className="mt-6">
              <button
                type="button"
                onClick={onNavigateToLogin}
                className="btn-tactile w-full rounded-xl bg-aurora-primary px-4 py-2.5 text-sm font-semibold text-aurora-on-accent shadow-xs hover:bg-aurora-primary-hover cursor-pointer"
              >
                {t('register.loginLink')}
              </button>
            </div>
          )}
          <div className="mt-8 flex items-center justify-end gap-3">
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text">
      {/* The header, the form card and the side panel are named, so Log in ⇄ Register glide (view transition). */}
      <header className="flex items-center justify-between px-6 py-4 [view-transition-name:auth-header]">
        <Logo />
        <div className="flex items-center space-x-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center gap-16 px-4 pb-16">
        <div className="hidden w-80 shrink-0 lg:block [view-transition-name:auth-aside]">
          <RegisterBenefits />
        </div>
        <section className="w-full max-w-md rounded-2xl bg-aurora-surface p-8 shadow-xl ring-1 ring-aurora-border [view-transition-name:auth-card]">
          <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-aurora-primary/10 text-aurora-link ring-1 ring-aurora-primary/20">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-aurora-text">
            {t('register.title')}
          </h1>
          <p className="mt-2 text-sm text-aurora-text-secondary">
            {t('register.subtitle')}
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
            {serverError && (
              <div
                role="alert"
                className="rounded-xl bg-aurora-danger/10 px-4 py-3 text-sm text-aurora-danger-bright ring-1 ring-aurora-danger/20"
              >
                {serverError.key === 'unexpected'
                  ? t('register.api.unexpected', { status: serverError.status })
                  : t(`register.api.${serverError.key}`)}
              </div>
            )}

            {/* INC-70: the name is entered here, so no name pop-up appears after the first login. */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(['firstName', 'lastName'] as const).map((field) => (
                <div key={field}>
                  <label htmlFor={field} className="block text-sm font-medium text-aurora-text">
                    {t(`register.${field}`)}
                  </label>
                  <input
                    type="text"
                    id={field}
                    autoComplete={field === 'firstName' ? 'given-name' : 'family-name'}
                    aria-invalid={Boolean(errors[field])}
                    aria-describedby={errors[field] ? `${field}-error` : undefined}
                    className={`${INPUT_BASE} mt-1.5 ${errors[field] ? INPUT_ERROR : INPUT_OK}`}
                    {...register(field)}
                  />
                  {errors[field] && (
                    <p id={`${field}-error`} className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
                      {t(`register.errors.${errors[field]?.message ?? 'required'}`, { max: 60 })}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-aurora-text">
                {t('register.email')}
              </label>
              <input
                type="email"
                id="email"
                autoComplete="email"
                placeholder={t('register.emailPlaceholder')}
                aria-invalid={Boolean(errors.email || fieldError === 'email' || emailConflict)}
                aria-describedby={errors.email || emailConflict ? 'email-error' : undefined}
                className={`mt-1.5 block w-full rounded-xl border bg-aurora-bg px-3.5 py-2.5 text-sm text-aurora-text placeholder:text-aurora-text-muted focus:outline-none focus:ring-2 ${
                  errors.email || fieldError === 'email' || emailConflict
                    ? 'border-aurora-danger/80 focus:border-aurora-danger focus:ring-aurora-danger/20'
                    : 'border-aurora-border focus:border-aurora-primary focus:ring-aurora-primary/20'
                }`}
                {...register('email', {
                  onBlur: () => {
                    void handleEmailBlur()
                  },
                  onChange: () => {
                    if (emailConflict) {
                      setEmailConflict(false)
                      if (fieldError === 'email') setFieldError(null)
                    }
                  },
                })}
              />
              {emailConflict ? (
                <div id="email-error" className="mt-1.5 flex items-center justify-between text-xs font-medium text-aurora-danger-bright">
                  <span>{t('register.api.conflict')}</span>
                  {onNavigateToLogin && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={onNavigateToLogin}
                      className="ml-2 font-medium text-aurora-link hover:text-aurora-muted underline cursor-pointer"
                    >
                      {t('register.loginLink')}
                    </button>
                  )}
                </div>
              ) : errors.email ? (
                <p id="email-error" className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
                  {t(`register.errors.${errors.email.message ?? 'required'}`, {
                    min: 8,
                  })}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-aurora-text">
                {t('register.password')}
              </label>
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.password || fieldError === 'password')}
                  aria-describedby={errors.password ? 'password-error password-hint' : 'password-hint'}
                  className={`${INPUT_BASE} pr-20 ${errors.password || fieldError === 'password' ? INPUT_ERROR : INPUT_OK}`}
                  {...register('password')}
                />
                <button
                  type="button"
                  data-testid="password-toggle"
                  aria-pressed={showPassword}
                  aria-controls="password"
                  onClick={() => setShowPassword((shown) => !shown)}
                  className="absolute inset-y-1 right-1 cursor-pointer rounded-lg px-3 text-xs font-semibold text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-primary"
                >
                  {showPassword ? t('register.hidePassword') : t('register.showPassword')}
                </button>
              </div>
              <p id="password-hint" className="mt-1.5 text-xs text-aurora-text-muted">
                {t('register.passwordHint', { min: 8 })}
              </p>
              {errors.password && (
                <p id="password-error" className="mt-1 text-xs font-medium text-aurora-danger-bright">
                  {t(`register.errors.${errors.password.message ?? 'required'}`, {
                    min: 8,
                  })}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="acceptPrivacy"
                  aria-invalid={Boolean(errors.acceptPrivacy)}
                  aria-describedby={errors.acceptPrivacy ? 'acceptPrivacy-error' : undefined}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-aurora-primary"
                  {...register('acceptPrivacy')}
                />
                <label htmlFor="acceptPrivacy" className="text-sm text-aurora-text-secondary">
                  {t('register.acceptPrivacy')}{' '}
                  <a
                    href="#privacy"
                    target="_blank"
                    rel="noopener"
                    data-testid="register-privacy-link"
                    className="font-medium text-aurora-link underline hover:text-aurora-muted"
                  >
                    {t('register.privacyLink')}
                  </a>
                </label>
              </div>
              {errors.acceptPrivacy && (
                <p id="acceptPrivacy-error" className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
                  {t('register.errors.privacy_required')}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-tactile w-full rounded-xl bg-aurora-primary px-4 py-2.5 text-sm font-semibold text-aurora-on-accent shadow-xs hover:bg-aurora-primary-hover focus:outline-none focus:ring-2 focus:ring-aurora-primary/40 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? t('register.submitting') : t('register.submit')}
            </button>
          </form>

          {onNavigateToLogin && (
            <div className="mt-6 text-center text-sm text-aurora-text-secondary">
              <span>{t('register.alreadyAccount')} </span>
              <button
                type="button"
                onClick={onNavigateToLogin}
                className="font-medium text-aurora-link hover:text-aurora-muted underline cursor-pointer"
              >
                {t('register.loginLink')}
              </button>
            </div>
          )}
        </section>
      </div>
      <SiteFooter />
    </main>
  )
}
