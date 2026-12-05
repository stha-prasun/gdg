const KEY = 'dw-admin-auth'

const read = () => {
  try {
    return typeof window !== 'undefined' && sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export const isSignedIn = read

export const signIn = () => {
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    /* storage unavailable — sign-in becomes a no-op */
  }
}

export const signOut = () => {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* storage unavailable — nothing to clear */
  }
}
