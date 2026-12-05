import { type ReactNode, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { clearAuth, isSignedIn, refreshSession } from '../lib/auth'

type AuthState = 'checking' | 'authenticated' | 'anonymous'

export const RequireAdmin = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>(
    isSignedIn() ? 'checking' : 'anonymous',
  )

  useEffect(() => {
    if (!isSignedIn()) {
      setState('anonymous')
      return
    }

    const controller = new AbortController()

    refreshSession(controller.signal)
      .then(() => setState('authenticated'))
      .catch(() => {
        if (controller.signal.aborted) return
        clearAuth()
        setState('anonymous')
      })

    return () => controller.abort()
  }, [])

  if (state === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-muted">
        Checking your session…
      </main>
    )
  }

  if (state === 'anonymous') return <Navigate to="/admin/login" replace />

  return children
}
