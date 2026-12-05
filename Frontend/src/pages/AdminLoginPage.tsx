import { type FormEvent, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useAppDispatch, useAppSelector } from '../store/hooks'
import {
  clearAuthError,
  loginAdmin,
  selectAuthError,
  selectAuthStatus,
  selectAuthSubmitting,
} from '../store/slices/authSlice'

export const AdminLoginPage = () => {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const status = useAppSelector(selectAuthStatus)
  const error = useAppSelector(selectAuthError)
  const submitting = useAppSelector(selectAuthSubmitting)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  if (status === 'checking' || status === 'authenticated') {
    return <Navigate to="/admin" replace />
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    try {
      await dispatch(loginAdmin({ email: email.trim(), password })).unwrap()
      navigate('/admin', { replace: true })
    } catch {
      return
    }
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
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  if (error) dispatch(clearAuthError())
                }}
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
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  if (error) dispatch(clearAuthError())
                }}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded border border-line bg-paper px-3 py-2.5 outline-none focus:border-accent"
              />
            </div>
          </div>

          {error && (
            <p className="mt-4 text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-5 w-full rounded bg-accent px-5 py-2.5 font-semibold text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>

          <p className="mt-3 text-center text-xs text-muted">
            Use your admin account credentials.
          </p>
        </form>

        <div className="mt-5 flex justify-center gap-4 text-sm">
          <Link to="/" className="underline hover:text-accent">
            ← Back to the site
          </Link>
        </div>
      </div>
    </main>
  )
}
