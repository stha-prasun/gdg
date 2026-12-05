import type { AuthSession } from './types'

const KEY = 'dw-admin-session'

export const readSession = (): AuthSession | null => {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw) as AuthSession
    if (
      typeof parsed?.csrfToken !== 'string' ||
      typeof parsed?.user?.id !== 'string'
    ) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

export const writeSession = (session: AuthSession) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    return
  }
}

export const clearSession = () => {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    return
  }
}

export const getCsrfToken = () => readSession()?.csrfToken ?? null

export const hasSession = () => readSession() !== null
