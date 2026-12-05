import { useEffect, useState } from 'react'
import { toDisaster } from '../lib/adapters'
import { API_BASE_URL } from '../lib/api'
import type { ApiDisaster } from '../lib/types'
import { useAppDispatch } from '../store/hooks'
import {
  adminDisasterCreated,
  adminDisasterUpdated,
  fetchAdminDisasters,
  type PipelineSummary,
  pipelineCompleted,
  pipelineFailed,
} from '../store/slices/disastersSlice'

export type AdminStreamStatus = 'connecting' | 'live' | 'offline'

interface StreamPayload {
  disaster?: ApiDisaster
  summary?: PipelineSummary
  message?: string
}

const STREAM_URL = `${API_BASE_URL}/disasters/admin/stream`

const parsePayload = (data: string): StreamPayload | null => {
  try {
    return JSON.parse(data) as StreamPayload
  } catch {
    return null
  }
}

export const useAdminDisasterStream = (): AdminStreamStatus => {
  const dispatch = useAppDispatch()
  const [status, setStatus] = useState<AdminStreamStatus>('connecting')

  useEffect(() => {
    const source = new EventSource(STREAM_URL, { withCredentials: true })

    setStatus('connecting')

    source.onopen = () => {
      setStatus('live')
      void dispatch(fetchAdminDisasters())
    }

    source.onerror = () => {
      setStatus('offline')
    }

    const handleDisaster = (event: Event) => {
      const message = event as MessageEvent<string>
      const payload = parsePayload(message.data)

      if (!payload?.disaster) return

      const disaster = toDisaster(payload.disaster, 'admin')

      if (message.type === 'disaster.created') {
        dispatch(adminDisasterCreated(disaster))
      } else if (message.type === 'disaster.updated') {
        dispatch(adminDisasterUpdated(disaster))
      }
    }

    const handleCompleted = (event: Event) => {
      const message = event as MessageEvent<string>
      const payload = parsePayload(message.data)

      if (payload?.summary) {
        dispatch(pipelineCompleted(payload.summary))
      }

      void dispatch(fetchAdminDisasters())
    }

    const handleFailed = (event: Event) => {
      const message = event as MessageEvent<string>
      const payload = parsePayload(message.data)

      dispatch(pipelineFailed(payload?.message ?? 'The disaster search failed'))
    }

    source.addEventListener('disaster.created', handleDisaster)
    source.addEventListener('disaster.updated', handleDisaster)
    source.addEventListener('pipeline.completed', handleCompleted)
    source.addEventListener('pipeline.failed', handleFailed)

    return () => {
      source.removeEventListener('disaster.created', handleDisaster)
      source.removeEventListener('disaster.updated', handleDisaster)
      source.removeEventListener('pipeline.completed', handleCompleted)
      source.removeEventListener('pipeline.failed', handleFailed)
      source.close()
    }
  }, [dispatch])

  return status
}
