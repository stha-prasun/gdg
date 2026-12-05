import { configureStore } from '@reduxjs/toolkit'
import authReducer from './slices/authSlice'
import disastersReducer from './slices/disastersSlice'
import subscribersReducer from './slices/subscribersSlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    disasters: disastersReducer,
    subscribers: subscribersReducer,
  },
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
