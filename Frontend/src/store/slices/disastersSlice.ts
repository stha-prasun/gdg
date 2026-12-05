import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit'
import { toDisaster } from '../../lib/adapters'
import { api, getErrorMessage } from '../../lib/api'
import type { Disaster } from '../../lib/types'
import type { RootState } from '../index'

export type LoadStatus = 'idle' | 'loading' | 'succeeded' | 'failed'
export type MutationStatus = 'idle' | 'loading' | 'succeeded' | 'failed'

export interface PipelineSummary {
  scanned: number
  verified: number
  inserted: number
  skipped: number
}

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
  pipelineSummary: PipelineSummary | null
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
  pipelineSummary: null,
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

const upsertAdminDisaster = (state: DisastersState, disaster: Disaster) => {
  const index = state.adminItems.findIndex((item) => item.id === disaster.id)

  if (index >= 0) {
    state.adminItems[index] = disaster
  } else {
    state.adminItems.unshift(disaster)
  }

  state.adminStatus = 'succeeded'
  state.adminError = null
}

const syncPublicDisaster = (state: DisastersState, disaster: Disaster) => {
  const index = state.publicItems.findIndex((item) => item.id === disaster.id)

  if (disaster.status === 'sent') {
    if (index >= 0) {
      state.publicItems[index] = disaster
    } else {
      state.publicItems.unshift(disaster)
    }

    return
  }

  if (index >= 0) {
    state.publicItems.splice(index, 1)
  }
}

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
    adminDisasterCreated: (state, action: PayloadAction<Disaster>) => {
      upsertAdminDisaster(state, action.payload)
    },
    adminDisasterUpdated: (state, action: PayloadAction<Disaster>) => {
      upsertAdminDisaster(state, action.payload)
      syncPublicDisaster(state, action.payload)
    },
    pipelineCompleted: (state, action: PayloadAction<PipelineSummary>) => {
      state.pipelineStatus = 'succeeded'
      state.pipelineError = null
      state.pipelineSummary = action.payload
    },
    pipelineFailed: (state, action: PayloadAction<string>) => {
      state.pipelineStatus = 'failed'
      state.pipelineError = action.payload
      state.pipelineSummary = null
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
        upsertAdminDisaster(state, action.payload)
        syncPublicDisaster(state, action.payload)
      })
      .addCase(decideDisaster.rejected, (state, action) => {
        state.decisionStatus = 'failed'
        state.decisionError = action.payload ?? 'Unable to update the alert'
      })
      .addCase(runDisasterPipeline.pending, (state) => {
        state.pipelineStatus = 'loading'
        state.pipelineError = null
        state.pipelineJobId = null
        state.pipelineSummary = null
      })
      .addCase(runDisasterPipeline.fulfilled, (state, action) => {
        state.pipelineStatus = 'succeeded'
        state.pipelineJobId = action.payload.jobId
      })
      .addCase(runDisasterPipeline.rejected, (state, action) => {
        state.pipelineStatus = 'failed'
        state.pipelineError = action.payload ?? 'Unable to start the search'
        state.pipelineSummary = null
      })
  },
})

export const {
  adminDisasterCreated,
  adminDisasterUpdated,
  clearDecisionError,
  clearPipelineError,
  pipelineCompleted,
  pipelineFailed,
} = disastersSlice.actions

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
export const selectPipelineSummary = (state: RootState) =>
  state.disasters.pipelineSummary

export default disastersSlice.reducer
