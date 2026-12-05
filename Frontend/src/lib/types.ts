export type Urgency = 'moderate' | 'high' | 'critical'

export type UiStatus = 'pending' | 'sent' | 'held'

export type ApiDisasterStatus = 'PENDING_REVIEW' | 'APPROVED' | 'HELD'

export interface Source {
  url?: string
  domain: string
  title?: string
}

export interface ApiSource {
  url: string
  domain: string
  title: string
  snippet?: string | null
  published?: string | null
}

export interface ApiUrgency {
  level: string
  model_level?: string
  model_score?: number
  all_scores?: Record<string, number>
  overridden?: boolean
  override_reasons?: string[]
}

export interface ApiVerification {
  verified?: boolean
  confidence?: number
  reasoning?: string
  layer1?: Record<string, unknown>
  used_extra_search?: boolean
}

export interface ApiDisaster {
  id: string
  title: string
  type: string
  country: string
  location: string
  eventDate: string | null
  summary: string
  sources: ApiSource[]
  verification?: ApiVerification
  urgency: ApiUrgency
  urgencyLevel?: string
  status?: ApiDisasterStatus
  fingerprint?: string
  decidedAt?: string | null
  decidedByUserId?: string | null
  createdAt?: string
  updatedAt?: string
  sentAt?: string | null
}

export interface Verification {
  confidence: number
  reasoning: string
}

export interface Disaster {
  id: string
  title: string
  type: string
  country: string
  location: string
  event_date: string | null
  summary: string
  sources: Source[]
  verification?: Verification
  urgency: { level: Urgency }
  status: UiStatus
  sentAt?: number
}

export interface AuthUser {
  id: string
  email: string
  role: string
  createdAt?: string
  updatedAt?: string
}

export interface AuthSession {
  user: AuthUser
  csrfToken: string
}
