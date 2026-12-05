import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api, getErrorMessage } from '../../lib/api'
import { clearSession, readSession, writeSession } from '../../lib/session'
import type { AuthSession } from '../../lib/types'
import type { RootState } from '../index'

export type AuthStatus = 'checking' | 'authenticated' | 'anonymous'

interface AuthState {
  user: AuthSession['user'] | null
  csrfToken: string | null
  status: AuthStatus
  submitting: boolean
  refreshing: boolean
  error: string | null
}

const stored = readSession()

const initialState: AuthState = {
  user: stored?.user ?? null,
  csrfToken: stored?.csrfToken ?? null,
  status: stored ? 'checking' : 'anonymous',
  submitting: false,
  refreshing: false,
  error: null,
}

export const loginAdmin = createAsyncThunk<
  AuthSession,
  { email: string; password: string },
  { rejectValue: string }
>('auth/loginAdmin', async ({ email, password }, { rejectWithValue }) => {
  try {
    const session = await api.auth.login(email, password)
    writeSession(session)
    return session
  } catch (error) {
    return rejectWithValue(getErrorMessage(error))
  }
})

export const refreshAdminSession = createAsyncThunk<
  AuthSession,
  void,
  { rejectValue: string }
>(
  'auth/refreshAdminSession',
  async (_, { rejectWithValue }) => {
    try {
      const session = await api.auth.me()
      writeSession(session)
      return session
    } catch (error) {
      clearSession()
      return rejectWithValue(getErrorMessage(error))
    }
  },
  {
    condition: (_, { getState }) => {
      const { auth } = getState() as RootState
      return auth.status === 'checking' && !auth.refreshing
    },
  },
)

export const logoutAdmin = createAsyncThunk<void>(
  'auth/logoutAdmin',
  async () => {
    const csrfToken = readSession()?.csrfToken
    clearSession()

    if (!csrfToken) return

    try {
      await api.auth.logout(csrfToken)
    } catch {
      return
    }
  },
)

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuth: (state) => {
      state.user = null
      state.csrfToken = null
      state.status = 'anonymous'
      state.submitting = false
      state.refreshing = false
      state.error = null
    },
    clearAuthError: (state) => {
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginAdmin.pending, (state) => {
        state.submitting = true
        state.error = null
      })
      .addCase(loginAdmin.fulfilled, (state, action) => {
        state.user = action.payload.user
        state.csrfToken = action.payload.csrfToken
        state.status = 'authenticated'
        state.submitting = false
        state.error = null
      })
      .addCase(loginAdmin.rejected, (state, action) => {
        state.submitting = false
        state.error = action.payload ?? 'Unable to sign in'
      })
      .addCase(refreshAdminSession.pending, (state) => {
        state.refreshing = true
      })
      .addCase(refreshAdminSession.fulfilled, (state, action) => {
        state.user = action.payload.user
        state.csrfToken = action.payload.csrfToken
        state.status = 'authenticated'
        state.refreshing = false
        state.error = null
      })
      .addCase(refreshAdminSession.rejected, (state) => {
        state.user = null
        state.csrfToken = null
        state.status = 'anonymous'
        state.refreshing = false
        state.error = null
      })
      .addCase(logoutAdmin.fulfilled, (state) => {
        state.user = null
        state.csrfToken = null
        state.status = 'anonymous'
        state.submitting = false
        state.refreshing = false
        state.error = null
      })
  },
})

export const { clearAuth, clearAuthError } = authSlice.actions

export const selectAuthStatus = (state: RootState) => state.auth.status
export const selectAuthUser = (state: RootState) => state.auth.user
export const selectAuthError = (state: RootState) => state.auth.error
export const selectAuthSubmitting = (state: RootState) => state.auth.submitting

export default authSlice.reducer
