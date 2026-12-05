import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { isSignedIn, signIn } from '../lib/auth'

export const AdminLoginPage = () => {
  const navigate = useNavigate()

  // Already signed in — no point showing the form again.
  if (isSignedIn()) return <Navigate to="/admin" replace />

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    signIn()
    navigate('/admin', { replace: true })
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="font-display text-2xl font-bold tracking-tight">
            Disaster Watch
          </p>
          <p className="mt-1 text-sm text-muted">Admin sign-in</p>
        </div>

        <form
          noValidate
          className="rounded-lg border border-line bg-surface p-6 shadow-sm"
          onSubmit={onSubmit}
        >
          <div className="space-y-4">
            <div>
              <label htmlFor="login-email" className="text-sm font-medium">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                placeholder="you@example.org"
                className="mt-1.5 w-full rounded border border-line bg-paper px-3 py-2.5 outline-none focus:border-accent"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="text-sm font-medium">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                className="mt-1.5 w-full rounded border border-line bg-paper px-3 py-2.5 outline-none focus:border-accent"
              />
            </div>
          </div>

          <button
            type="submit"
            className="mt-5 w-full rounded bg-accent px-5 py-2.5 font-semibold text-accent-ink transition hover:opacity-90"
          >
            Sign in
          </button>

          <p className="mt-3 text-center text-xs text-muted">
            Demo build — any credentials work.
          </p>
        </form>

        <div className="mt-5 flex justify-center gap-4 text-sm">
          <Link to="/" className="underline hover:text-accent">
            ← Back to home
          </Link>
          <Link to="/citizen" className="underline hover:text-accent">
            View citizen site
          </Link>
        </div>
      </div>
    </main>
  )
}
