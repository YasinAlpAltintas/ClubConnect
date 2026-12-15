import { useState, useEffect, useRef } from 'react'
import { withViewTransition } from './lib/viewTransition'
import RegisterPage from './pages/RegisterPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import LobbyPage, { type AuthenticatedMember } from './pages/LobbyPage'
import DashboardPage from './pages/DashboardPage'
import InfoPage from './pages/InfoPage'
import SettingsPage from './pages/SettingsPage'
import PreferencesSync from './components/PreferencesSync'
import { loadAccountPreferences } from './lib/preferencesSync'
import { INFO_PAGES, type InfoPageKind } from './components/SiteFooter'
import {
  getTokenRemainingTimeMs,
  getStoredToken,
  setStoredToken,
  removeStoredToken,
  parseJwt,
  isTokenExpired,
} from './lib/jwt'
import { logoutMember } from './lib/api'

export type AppView = 'landing' | 'register' | 'login' | 'lobby' | 'dashboard' | 'settings' | InfoPageKind

/** The footer pages (INC-67) are public: anyone can open #privacy, #terms or #contact. */
function infoPageFromHash(hash: string): InfoPageKind | null {
  const page = hash.replace(/^#/, '')
  return (INFO_PAGES as readonly string[]).includes(page) ? (page as InfoPageKind) : null
}

function isInfoPage(view: AppView): view is InfoPageKind {
  return (INFO_PAGES as readonly string[]).includes(view)
}

export interface AppProps {
  initialView?: AppView
  initialMember?: AuthenticatedMember | null
  initialSessionExpired?: boolean
}

interface InitialAuthState {
  member: AuthenticatedMember | null
  sessionExpired: boolean
  view: AppView
}

function resolveInitialState(
  initialView?: AppView,
  initialMember?: AuthenticatedMember | null,
  initialSessionExpired = false
): InitialAuthState {
  if (initialMember !== undefined) {
    let resolvedView: AppView =
      initialView ?? (initialMember ? 'lobby' : initialSessionExpired ? 'login' : 'landing')
    if (typeof window !== 'undefined') {
      if (initialSessionExpired) {
        resolvedView = 'login'
      } else if (window.location.hash === '#login') {
        resolvedView = 'login'
      } else if (window.location.hash.startsWith('#dashboard')) {
        resolvedView = initialMember ? 'dashboard' : 'login'
      } else if (window.location.hash === '#lobby') {
        resolvedView = initialMember ? 'lobby' : 'login'
      } else if (window.location.hash === '#settings') {
        resolvedView = 'settings'
      } else if (window.location.hash === '#register') {
        resolvedView = 'register'
      } else if (infoPageFromHash(window.location.hash)) {
        resolvedView = infoPageFromHash(window.location.hash)!
      }
    }
    return {
      member: initialMember,
      sessionExpired: initialSessionExpired,
      view: resolvedView,
    }
  }

  const token = getStoredToken()
  let member: AuthenticatedMember | null = null
  let sessionExpired = initialSessionExpired

  if (token) {
    if (isTokenExpired(token)) {
      removeStoredToken()
      sessionExpired = true
    } else {
      const claims = parseJwt(token)
      if (claims?.sub && claims?.email) {
        member = {
          memberId: claims.sub,
          email: claims.email,
          displayName: claims.name || null,
          token,
        }
      } else {
        removeStoredToken()
      }
    }
  }

  let view: AppView = initialView ?? 'landing'
  if (!initialView) {
    if (sessionExpired) {
      view = 'login'
      if (typeof window !== 'undefined' && window.location.hash !== '#login') {
        window.location.hash = '#login'
      }
    } else if (typeof window !== 'undefined' && window.location.hash === '#login') {
      view = 'login'
    } else if (typeof window !== 'undefined' && window.location.hash.startsWith('#dashboard')) {
      view = member ? 'dashboard' : 'login'
    } else if (typeof window !== 'undefined' && window.location.hash === '#lobby') {
      view = member ? 'lobby' : 'login'
    } else if (typeof window !== 'undefined' && window.location.hash === '#settings') {
      // INC-54: Settings is for logged-in members only. Visitors see the login form here and land on
      // Settings after logging in (see the 'settings' view below).
      view = 'settings'
    } else if (typeof window !== 'undefined' && window.location.hash === '#register') {
      view = 'register'
    } else if (typeof window !== 'undefined' && infoPageFromHash(window.location.hash)) {
      view = infoPageFromHash(window.location.hash)!
    } else if (member) {
      view = 'lobby'
    } else {
      // Visitors who are not logged in start on the public landing page (INC-49).
      view = 'landing'
    }
  }

  return { member, sessionExpired, view }
}

export default function App({
  initialView,
  initialMember,
  initialSessionExpired = false,
}: AppProps = {}) {
  const [initial] = useState(() =>
    resolveInitialState(initialView, initialMember, initialSessionExpired)
  )

  const [member, setMember] = useState<AuthenticatedMember | null>(initial.member)
  const [sessionExpired, setSessionExpired] = useState(initial.sessionExpired)
  const [view, setView] = useState<AppView>(initial.view)
  // The view on screen, also for the hash-change handler (which is not recreated on every view).
  const viewRef = useRef(view)
  viewRef.current = view

  // Log in ⇄ Register glide into each other (view transition); every other change is instant.
  function showView(target: AppView) {
    const current = viewRef.current
    // Remember the target right away: the hash change that follows a click must not start a
    // second transition to the same page (that would cancel the first).
    viewRef.current = target
    const isAuth = (v: AppView) => v === 'login' || v === 'register'
    if (current !== target && isAuth(current) && isAuth(target)) {
      withViewTransition(() => setView(target))
    } else {
      setView(target)
    }
  }

  useEffect(() => {
    function handleHashChange() {
      const hash = window.location.hash
      const token = getStoredToken()
      const hasValidToken = Boolean(token && !isTokenExpired(token))
      const isAuth = Boolean(member || hasValidToken)

      if (!member && hasValidToken && token) {
        const claims = parseJwt(token)
        if (claims?.sub && claims?.email) {
          setMember({
            memberId: claims.sub,
            email: claims.email,
            displayName: claims.name || null,
            token,
          })
        }
      }

      if (hash === "#login") {
        showView("login")
      } else if (hash === "#register") {
        showView("register")
      } else if (hash.startsWith("#dashboard")) {
        setView(isAuth ? "dashboard" : "login")
      } else if (hash === "#lobby") {
        setView(isAuth ? "lobby" : "login")
      } else if (hash === "#settings") {
        setView("settings")
      } else if (infoPageFromHash(hash)) {
        setView(infoPageFromHash(hash)!)
      } else if (hash === "" || hash === "#") {
        setView(isAuth ? "lobby" : "landing")
      }
    }

    window.addEventListener("hashchange", handleHashChange)
    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [member])

  function navigateTo(target: AppView, detailId?: string) {
    showView(target)
    if (typeof window !== 'undefined') {
      const targetHash = detailId ? `#${target}/${detailId}` : `#${target}`
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash
      }
    }
  }

  function handleExpireSession() {
    removeStoredToken()
    setMember(null)
    setSessionExpired(true)
    navigateTo('login')
  }

  useEffect(() => {
    if (!member?.token || (view !== 'lobby' && view !== 'dashboard' && view !== 'settings')) {
      return
    }

    const remainingMs = getTokenRemainingTimeMs(member.token)
    const timer = setTimeout(() => {
      handleExpireSession()
    }, remainingMs)

    return () => clearTimeout(timer)
  }, [member, view])

  const page = (() => {
  if (isInfoPage(view)) {
    return (
      <InfoPage
        kind={view}
        onBack={() => {
          // Back to the page the footer link was clicked on; a direct visit goes to the start page.
          if (window.history.length > 1) {
            window.history.back()
          } else {
            navigateTo(member ? 'lobby' : 'landing')
          }
        }}
      />
    )
  }

  if (view === 'landing' && !member) {
    return (
      <LandingPage
        onGetStarted={() => {
          setSessionExpired(false)
          navigateTo('register')
        }}
        onLogin={() => {
          setSessionExpired(false)
          navigateTo('login')
        }}
      />
    )
  }

  if (view === 'lobby' || view === 'landing') {
    if (member) {
      return (
        <LobbyPage
          member={member}
          onLogout={() => {
            if (member?.token) {
              void logoutMember(member.token)
            }
            removeStoredToken()
            setMember(null)
            setSessionExpired(false)
            navigateTo('login')
          }}
          onSessionExpired={handleExpireSession}
          onEnterDashboard={(clubId) => navigateTo('dashboard', clubId)}
        />
      )
    }
    return (
      <LoginPage
        sessionExpired={sessionExpired}
        onLoginSuccess={(authMember) => {
          if (authMember.token) {
            setStoredToken(authMember.token)
          }
          setSessionExpired(false)
          // INC-58: apply the account's preferences before the next page shows, so it does not flash.
          void loadAccountPreferences(authMember.token ?? '').finally(() => {
            setMember(authMember)
            navigateTo('lobby')
          })
        }}
        onNavigateToRegister={() => {
          setSessionExpired(false)
          navigateTo('register')
        }}
      />
    )
  }

  if (view === 'dashboard') {
    if (member) {
      const clubIdFromHash =
        typeof window !== 'undefined' && window.location.hash.startsWith('#dashboard/')
          ? window.location.hash.split('/')[1]
          : undefined

      return (
        <DashboardPage
          member={member}
          initialActiveClubId={clubIdFromHash}
          onLogout={() => {
            if (member?.token) {
              void logoutMember(member.token)
            }
            removeStoredToken()
            setMember(null)
            setSessionExpired(false)
            navigateTo('login')
          }}
          onNavigateToLobby={() => navigateTo('lobby')}
          onSessionExpired={handleExpireSession}
        />
      )
    }
    return (
      <LoginPage
        sessionExpired={sessionExpired}
        onLoginSuccess={(authMember) => {
          if (authMember.token) {
            setStoredToken(authMember.token)
          }
          setSessionExpired(false)
          // INC-58: apply the account's preferences before the next page shows, so it does not flash.
          void loadAccountPreferences(authMember.token ?? '').finally(() => {
            setMember(authMember)
            navigateTo('dashboard')
          })
        }}
        onNavigateToRegister={() => {
          setSessionExpired(false)
          navigateTo('register')
        }}
      />
    )
  }

  if (view === 'settings') {
    if (member) {
      return (
        <SettingsPage
          member={member}
          onMemberUpdated={(updated) => {
            if (updated.token) setStoredToken(updated.token)
            setMember(updated)
          }}
          onLogout={() => {
            if (member?.token) {
              void logoutMember(member.token)
            }
            removeStoredToken()
            setMember(null)
            setSessionExpired(false)
            navigateTo('login')
          }}
          onBack={() => {
            // Back to the page Settings was opened from; a direct visit goes to the lobby.
            if (window.history.length > 1) {
              window.history.back()
            } else {
              navigateTo('lobby')
            }
          }}
        />
      )
    }
    return (
      <LoginPage
        sessionExpired={sessionExpired}
        onLoginSuccess={(authMember) => {
          if (authMember.token) {
            setStoredToken(authMember.token)
          }
          setSessionExpired(false)
          // INC-58: apply the account's preferences before the next page shows, so it does not flash.
          void loadAccountPreferences(authMember.token ?? '').finally(() => {
            setMember(authMember)
            navigateTo('settings')
          })
        }}
        onNavigateToRegister={() => {
          setSessionExpired(false)
          navigateTo('register')
        }}
      />
    )
  }

  if (view === 'login') {
    return (
      <LoginPage
        sessionExpired={sessionExpired}
        onLoginSuccess={(authMember) => {
          if (authMember.token) {
            setStoredToken(authMember.token)
          }
          setSessionExpired(false)
          // INC-58: apply the account's preferences before the next page shows, so it does not flash.
          void loadAccountPreferences(authMember.token ?? '').finally(() => {
            setMember(authMember)
            navigateTo('lobby')
          })
        }}
        onNavigateToRegister={() => {
          setSessionExpired(false)
          navigateTo('register')
        }}
      />
    )
  }

  return (
    <RegisterPage
      onNavigateToLogin={() => {
        setSessionExpired(false)
        navigateTo('login')
      }}
    />
  )
  })()

  return (
    <>
      {/* INC-53: each view enters with a short fade and slide. */}
      <div key={view} className="animate-page-enter">
        {page}
      </div>
      {member?.token && <PreferencesSync token={member.token} />}
    </>
  )
}
