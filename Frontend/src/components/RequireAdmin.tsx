import { type ReactNode, useEffect } from 'react'
import { Navigate } from 'react-router'
import { useAppDispatch, useAppSelector } from '../store/hooks'
import {
  refreshAdminSession,
  selectAuthStatus,
} from '../store/slices/authSlice'

export const RequireAdmin = ({ children }: { children: ReactNode }) => {
  const dispatch = useAppDispatch()
  const status = useAppSelector(selectAuthStatus)

  useEffect(() => {
    if (status !== 'checking') return

    void dispatch(refreshAdminSession())
  }, [dispatch, status])

  if (status === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-muted">
        Checking your session…
      </main>
    )
  }

  if (status === 'anonymous') return <Navigate to="/admin/login" replace />

  return children
}
