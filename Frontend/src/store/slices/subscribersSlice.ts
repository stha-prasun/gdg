import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api, getErrorMessage } from '../../lib/api'
import type { RootState } from '../index'

type SubscribeStatus = 'idle' | 'loading' | 'succeeded' | 'failed'

interface SubscribersState {
  status: SubscribeStatus
  message: string | null
  error: string | null
}

const initialState: SubscribersState = {
  status: 'idle',
  message: null,
  error: null,
}

export const subscribeEmail = createAsyncThunk<
  { message: string },
  string,
  { rejectValue: string }
>('subscribers/subscribeEmail', async (email, { rejectWithValue }) => {
  try {
    return await api.subscribers.subscribe(email)
  } catch (error) {
    return rejectWithValue(getErrorMessage(error))
  }
})

const subscribersSlice = createSlice({
  name: 'subscribers',
  initialState,
  reducers: {
    resetSubscription: (state) => {
      state.status = 'idle'
      state.message = null
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(subscribeEmail.pending, (state) => {
        state.status = 'loading'
        state.message = null
        state.error = null
      })
      .addCase(subscribeEmail.fulfilled, (state, action) => {
        state.status = 'succeeded'
        state.message = action.payload.message
      })
      .addCase(subscribeEmail.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload ?? 'Unable to subscribe'
      })
  },
})

export const { resetSubscription } = subscribersSlice.actions

export const selectSubscribeStatus = (state: RootState) =>
  state.subscribers.status
export const selectSubscribeMessage = (state: RootState) =>
  state.subscribers.message
export const selectSubscribeError = (state: RootState) =>
  state.subscribers.error

export default subscribersSlice.reducer
