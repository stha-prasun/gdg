import { api } from './api'
import { clearSession, hasSession, readSession, writeSession } from './session'
import type { AuthSession } from './types'

export const isSignedIn = hasSession

export const getSession = readSession

export const signIn = async (
  email: string,
  password: string,
): Promise<AuthSession> => {
  const session = await api.auth.login(email, password)
  writeSession(session)
  return session
}

export const refreshSession = async (
  signal?: AbortSignal,
): Promise<AuthSession> => {
  const session = await api.auth.me(signal)
  writeSession(session)
  return session
}

export const signOut = async (): Promise<void> => {
  const csrfToken = readSession()?.csrfToken
  clearSession()

  if (!csrfToken) return

  try {
    await api.auth.logout(csrfToken)
  } catch {
    return
  }
}

export const clearAuth = clearSession
