import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { isSignedIn } from '../lib/auth'

export const RequireAdmin = ({ children }: { children: ReactNode }) => {
  if (!isSignedIn()) return <Navigate to="/admin/login" replace />
  return children
}
