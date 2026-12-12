'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { isDemoMode } from '@/lib/demo/data'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import { Loader2, MailWarning } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { GoogleIcon } from '@/components/auth/signup-account'
import { LOGIN_CONTINUE_PATH, safeNextPath, type AuthErrorCode } from '@/lib/auth/safe-next'

// With no `?redirectTo=`, sign-in lands on /login/continue, which the proxy
// resolves to a remembered destination or the homepage (or the onboarding
// wizard / MFA / /admin as needed). See landingUrl in src/proxy.ts.
const DEFAULT_LANDING = LOGIN_CONTINUE_PATH

// Only same-origin relative paths (src/lib/auth/safe-next.ts): no open
// redirect via `?redirectTo=`.
function safeRedirect(target: string | null): string {
  return safeNextPath(target) ?? DEFAULT_LANDING
}

/** Which /signup path to reopen after a failed Google sign-up, from where it was headed. */
function signupRetryHref(redirectTo: string): string {
  const [path, query = ''] = redirectTo.split('?')
  if (path === '/onboarding/organization/account') {
    const source = new URLSearchParams(query).get('source')
    const start = source === 'COMPANY' ? 'company' : source === 'HIRING' ? 'hiring' : 'practice'
    return `/signup?start=${start}`
  }
  if (path === '/onboarding/client/account') return '/signup?start=client'
  if (path === '/onboarding/unsure') return '/signup?start=unsure'
  if (path === '/onboarding/account') return '/signup?start=independent'
  return '/signup'
}

const AUTH_ERROR_COPY: Record<AuthErrorCode, { title: string; body: string }> = {
  oauth_cancelled: {
    title: 'Google sign-in was cancelled',
    body: 'Nothing was changed. You can try again whenever you’re ready.',
  },
  oauth_failed: {
    title: 'We couldn’t finish signing you in',
    body: 'The sign-in attempt didn’t complete. Start a fresh attempt below — your place is kept.',
  },
  link_expired: {
    title: 'That link has expired',
    body: 'Sign-in and confirmation links only work for a short time. Start a fresh attempt below — if your email isn’t confirmed yet, signing in with your password will offer a new confirmation email.',
  },
}

function parseAuthError(raw: string | null): AuthErrorCode | null {
  return raw === 'oauth_cancelled' || raw === 'oauth_failed' || raw === 'link_expired' ? raw : null
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginForm />
    </Suspense>
  )
}

function LoginFormFallback() {
  return (
    <div>
      <h1 className="text-2xl font-black tracking-tight text-[#1a1a17]">
        Welcome back
      </h1>
      <p className="mt-1.5 text-sm text-[#5f5d57]">
        Sign in to your Ocora account to continue
      </p>
    </div>
  )
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTo = safeRedirect(searchParams.get('redirectTo'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  // Set to the email that tried to sign in before confirming it.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const noGoogleAccount = searchParams.get('error') === 'no_google_account'
  // A failed/cancelled/expired Google or email-link round trip (/callback).
  const authError = parseAuthError(searchParams.get('error'))
  const failedSignup = authError !== null && searchParams.get('from') === 'signup'

  // Existing Google accounts only: /callback undoes any account this creates.
  async function handleGoogle() {
    if (googleLoading) return
    setGoogleLoading(true)
    if (isDemoMode()) {
      router.push(redirectTo)
      return
    }
    const origin = (process.env.NEXT_PUBLIC_APP_URL || window.location.origin).replace(/\/$/, '')
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${origin}/callback?intent=login&next=${encodeURIComponent(redirectTo)}` },
    })
    if (error) {
      toast.error('Could not start Google sign-in. Please try again.')
      setGoogleLoading(false)
    }
  }

  async function handleResend() {
    if (!unconfirmedEmail || resending) return
    setResending(true)
    // Server route: rate-limited, and the email link goes through /callback
    // (PKCE exchange). A browser-side resend has no redirect, so the link
    // fell back to the bare Site URL.
    try {
      const res = await fetch('/api/auth/resend-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: unconfirmedEmail }),
      })
      if (res.status === 429) {
        toast.error('Please wait a minute before requesting another email.')
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      toast.success('Confirmation email sent. Check your inbox and spam folder.')
    } catch {
      toast.error('Couldn’t resend the email — please try again.')
    } finally {
      setResending(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setUnconfirmedEmail(null)

    if (isDemoMode()) {
      toast.success('Welcome to Ocora demo!')
      router.push(redirectTo)
      return
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        if (body.code === 'email_not_confirmed') {
          setUnconfirmedEmail(email.trim().toLowerCase())
          setLoading(false)
          return
        }
        toast.error(body.error || 'Could not sign in')
        setLoading(false)
        return
      }
    } catch {
      toast.error('Network error — please try again')
      setLoading(false)
      return
    }

    toast.success('Signed in successfully')
    router.push(redirectTo)
    router.refresh()
  }

  return (
    <div>
      <h1 className="text-2xl font-black tracking-tight text-[#1a1a17]">
        Welcome back
      </h1>
      <p className="mt-1.5 text-sm text-[#5f5d57]">
        Sign in to your Ocora account to continue
      </p>

      {unconfirmedEmail && (
        <div
          role="alert"
          className="mt-6 flex gap-3 rounded-lg border border-[#ecd3a3] bg-[#fbf0dc] p-4"
        >
          <MailWarning className="mt-0.5 h-5 w-5 shrink-0 text-[#8a5a00]" />
          <div className="text-sm text-[#1a1a17]">
            <p className="font-semibold">Your account isn&apos;t confirmed yet</p>
            <p className="mt-1 text-[#5f5d57]">
              We sent a confirmation link to{' '}
              <span className="font-medium text-[#1a1a17]">{unconfirmedEmail}</span>.
              Click it to activate your account, then sign in. Don&apos;t see
              it? Check your spam or junk folder.
            </p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="mt-2 inline-flex items-center font-semibold text-[#2f3cf5] hover:underline disabled:opacity-60"
            >
              {resending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Resend confirmation email
            </button>
          </div>
        </div>
      )}

      {authError && (
        <div role="alert" className="mt-6 rounded-lg border border-[#ecd3a3] bg-[#fbf0dc] p-4 text-sm text-[#1a1a17]">
          <p className="font-semibold">{AUTH_ERROR_COPY[authError].title}</p>
          <p className="mt-1 text-[#5f5d57]">{AUTH_ERROR_COPY[authError].body}</p>
          {failedSignup && (
            <p className="mt-2 text-[#5f5d57]">
              Were you creating an account?{' '}
              <Link href={signupRetryHref(redirectTo)} className="font-semibold text-[#2f3cf5] hover:underline">
                Restart sign-up
              </Link>
              . Already have one? Sign in below.
            </p>
          )}
        </div>
      )}

      {noGoogleAccount && (
        <div role="alert" className="mt-6 rounded-lg border border-[#ecd3a3] bg-[#fbf0dc] p-4 text-sm text-[#1a1a17]">
          <p className="font-semibold">No Ocora account uses that Google account</p>
          <p className="mt-1 text-[#5f5d57]">
            Sign in with your email and password, or{' '}
            <Link href="/signup" className="font-semibold text-[#2f3cf5] hover:underline">
              create an account
            </Link>{' '}
            (you can use Google there).
          </p>
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        onClick={handleGoogle}
        disabled={googleLoading}
        className="mt-8 h-11 w-full text-sm font-semibold text-[#1a1a17]"
      >
        {googleLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <GoogleIcon />}
        Continue with Google
      </Button>
      <p className="mt-2 text-center text-xs text-[#706d65]">For accounts created with Google.</p>

      <div className="mt-6 flex items-center gap-3 text-xs text-[#706d65]">
        <span className="h-px flex-1 bg-[#e3dfd6]" />
        or sign in with email
        <span className="h-px flex-1 bg-[#e3dfd6]" />
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-sm font-semibold text-[#1a1a17]">
            Email address
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="h-11"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-sm font-semibold text-[#1a1a17]">
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#2f3cf5] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="h-11"
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="h-11 w-full bg-[#2f3cf5] text-sm font-bold text-white hover:bg-[#2330c8]"
        >
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Sign In
        </Button>
      </form>

      <Separator className="my-6" />

      <p className="text-center text-sm text-[#5f5d57]">
        Don&apos;t have an account?{' '}
        <Link
          href="/signup"
          className="font-bold text-[#2f3cf5] hover:underline"
        >
          Create one free
        </Link>
      </p>
    </div>
  )
}
