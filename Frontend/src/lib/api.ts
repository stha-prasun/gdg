import { getCsrfToken } from './session'
import type { ApiDisaster, AuthSession } from './types'

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1'
).replace(/\/$/, '')

const CSRF_HEADER = 'x-csrf-token'

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  signal?: AbortSignal
  csrfToken?: string
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const payload = (await response.json()) as { message?: unknown }
    if (typeof payload.message === 'string') return payload.message
    if (Array.isArray(payload.message)) {
      return payload.message
        .filter((item) => typeof item === 'string')
        .join(', ')
    }
  } catch {
    return `Request failed with status ${response.status}`
  }

  return `Request failed with status ${response.status}`
}

const request = async <T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (method !== 'GET') {
    const csrfToken = options.csrfToken ?? getCsrfToken()
    if (csrfToken) headers[CSRF_HEADER] = csrfToken
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  })

  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response))
  }

  if (response.status === 204) {
    return undefined as T
  }

  const text = await response.text()
  return text ? (JSON.parse(text) as T) : (undefined as T)
}

export const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong'

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<AuthSession>('/auth/login', {
        method: 'POST',
        body: { email, password },
      }),
    logout: (csrfToken?: string) =>
      request<void>('/auth/logout', {
        method: 'POST',
        csrfToken,
      }),
    me: (signal?: AbortSignal) =>
      request<AuthSession>('/auth/me', {
        signal,
      }),
  },
  disasters: {
    public: (signal?: AbortSignal) =>
      request<ApiDisaster[]>('/disasters?limit=100', {
        signal,
      }),
    admin: (signal?: AbortSignal) =>
      request<ApiDisaster[]>('/disasters/admin', {
        signal,
      }),
    decide: (id: string, decision: 'APPROVE' | 'HOLD' | 'RESTORE') =>
      request<ApiDisaster>(
        `/disasters/admin/${encodeURIComponent(id)}/decision`,
        {
          method: 'POST',
          body: { decision },
        },
      ),
    runPipeline: () =>
      request<{ jobId: string | null }>('/disasters/admin/pipeline/run', {
        method: 'POST',
      }),
  },
  subscribers: {
    subscribe: (email: string) =>
      request<{ message: string }>('/subscribers', {
        method: 'POST',
        body: { email },
      }),
  },
}
