import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { toDisaster } from '../../lib/adapters'
import { api, getErrorMessage } from '../../lib/api'
import type { Disaster } from '../../lib/types'
import type { RootState } from '../index'

export type LoadStatus = 'idle' | 'loading' | 'succeeded' | 'failed'
export type MutationStatus = 'idle' | 'loading' | 'succeeded' | 'failed'

interface DisastersState {
  publicItems: Disaster[]
  adminItems: Disaster[]
  publicStatus: LoadStatus
  adminStatus: LoadStatus
  publicError: string | null
  adminError: string | null
  decisionStatus: MutationStatus
  decisionError: string | null
  pipelineStatus: MutationStatus
  pipelineError: string | null
  pipelineJobId: string | null
}

const initialState: DisastersState = {
  publicItems: [],
  adminItems: [],
  publicStatus: 'idle',
  adminStatus: 'idle',
  publicError: null,
  adminError: null,
  decisionStatus: 'idle',
  decisionError: null,
  pipelineStatus: 'idle',
  pipelineError: null,
  pipelineJobId: null,
}

export const fetchPublicDisasters = createAsyncThunk<
  Disaster[],
  void,
  { rejectValue: string }
>(
  'disasters/fetchPublicDisasters',
  async (_, { rejectWithValue }) => {
    try {
      const data = await api.disasters.public()
      return data.map((item) => toDisaster(item, 'public'))
    } catch (error) {
      return rejectWithValue(getErrorMessage(error))
    }
  },
  {
    condition: (_, { getState }) => {
      const { disasters } = getState() as RootState
      return disasters.publicStatus !== 'loading'
    },
  },
)

export const fetchAdminDisasters = createAsyncThunk<
  Disaster[],
  void,
  { rejectValue: string }
>(
  'disasters/fetchAdminDisasters',
  async (_, { rejectWithValue }) => {
    try {
      const data = await api.disasters.admin()
      return data.map((item) => toDisaster(item, 'admin'))
    } catch (error) {
      return rejectWithValue(getErrorMessage(error))
    }
  },
  {
    condition: (_, { getState }) => {
      const { disasters } = getState() as RootState
      return disasters.adminStatus !== 'loading'
    },
  },
)

export const decideDisaster = createAsyncThunk<
  Disaster,
  { id: string; decision: 'APPROVE' | 'HOLD' | 'RESTORE' },
  { rejectValue: string }
>('disasters/decideDisaster', async ({ id, decision }, { rejectWithValue }) => {
  try {
    const updated = await api.disasters.decide(id, decision)
    return toDisaster(updated, 'admin')
  } catch (error) {
    return rejectWithValue(getErrorMessage(error))
  }
})

export const runDisasterPipeline = createAsyncThunk<
  { jobId: string | null },
  void,
  { rejectValue: string }
>('disasters/runDisasterPipeline', async (_, { rejectWithValue }) => {
  try {
    return await api.disasters.runPipeline()
  } catch (error) {
    return rejectWithValue(getErrorMessage(error))
  }
})

const disastersSlice = createSlice({
  name: 'disasters',
  initialState,
  reducers: {
    clearDecisionError: (state) => {
      state.decisionError = null
    },
    clearPipelineError: (state) => {
      state.pipelineError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPublicDisasters.pending, (state) => {
        state.publicStatus = 'loading'
        state.publicError = null
      })
      .addCase(fetchPublicDisasters.fulfilled, (state, action) => {
        state.publicStatus = 'succeeded'
        state.publicItems = action.payload
      })
      .addCase(fetchPublicDisasters.rejected, (state, action) => {
        state.publicStatus = 'failed'
        state.publicError = action.payload ?? 'Unable to load updates'
      })
      .addCase(fetchAdminDisasters.pending, (state) => {
        state.adminStatus = 'loading'
        state.adminError = null
      })
      .addCase(fetchAdminDisasters.fulfilled, (state, action) => {
        state.adminStatus = 'succeeded'
        state.adminItems = action.payload
      })
      .addCase(fetchAdminDisasters.rejected, (state, action) => {
        state.adminStatus = 'failed'
        state.adminError = action.payload ?? 'Unable to load the queue'
      })
      .addCase(decideDisaster.pending, (state) => {
        state.decisionStatus = 'loading'
        state.decisionError = null
      })
      .addCase(decideDisaster.fulfilled, (state, action) => {
        state.decisionStatus = 'succeeded'
        state.decisionError = null

        const updated = action.payload
        const adminIndex = state.adminItems.findIndex(
          (item) => item.id === updated.id,
        )

        if (adminIndex >= 0) {
          state.adminItems[adminIndex] = updated
        }

        const publicIndex = state.publicItems.findIndex(
          (item) => item.id === updated.id,
        )

        if (updated.status === 'sent') {
          if (publicIndex >= 0) {
            state.publicItems[publicIndex] = updated
          } else {
            state.publicItems.unshift(updated)
          }
        } else if (publicIndex >= 0) {
          state.publicItems.splice(publicIndex, 1)
        }
      })
      .addCase(decideDisaster.rejected, (state, action) => {
        state.decisionStatus = 'failed'
        state.decisionError = action.payload ?? 'Unable to update the alert'
      })
      .addCase(runDisasterPipeline.pending, (state) => {
        state.pipelineStatus = 'loading'
        state.pipelineError = null
        state.pipelineJobId = null
      })
      .addCase(runDisasterPipeline.fulfilled, (state, action) => {
        state.pipelineStatus = 'succeeded'
        state.pipelineJobId = action.payload.jobId
      })
      .addCase(runDisasterPipeline.rejected, (state, action) => {
        state.pipelineStatus = 'failed'
        state.pipelineError = action.payload ?? 'Unable to start the search'
      })
  },
})

export const { clearDecisionError, clearPipelineError } = disastersSlice.actions

export const selectPublicDisasters = (state: RootState) =>
  state.disasters.publicItems
export const selectAdminDisasters = (state: RootState) =>
  state.disasters.adminItems
export const selectPublicStatus = (state: RootState) =>
  state.disasters.publicStatus
export const selectAdminStatus = (state: RootState) =>
  state.disasters.adminStatus
export const selectPublicError = (state: RootState) =>
  state.disasters.publicError
export const selectAdminError = (state: RootState) => state.disasters.adminError
export const selectDecisionStatus = (state: RootState) =>
  state.disasters.decisionStatus
export const selectDecisionError = (state: RootState) =>
  state.disasters.decisionError
export const selectPipelineStatus = (state: RootState) =>
  state.disasters.pipelineStatus
export const selectPipelineError = (state: RootState) =>
  state.disasters.pipelineError
export const selectPipelineJobId = (state: RootState) =>
  state.disasters.pipelineJobId

export default disastersSlice.reducer
