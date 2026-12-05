import type {
  ApiDisaster,
  ApiDisasterStatus,
  Disaster,
  UiStatus,
  Urgency,
} from './types'

const STATUS: Record<ApiDisasterStatus, UiStatus> = {
  PENDING_REVIEW: 'pending',
  APPROVED: 'sent',
  HELD: 'held',
}

const normalizeUrgency = (value: string | undefined): Urgency => {
  const level = value?.toLowerCase()
  return level === 'high' || level === 'critical' ? level : 'moderate'
}

const toTimestamp = (value: string | null | undefined): number | undefined => {
  if (!value) return undefined
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

export const toDisaster = (
  raw: ApiDisaster,
  source: 'public' | 'admin',
): Disaster => ({
  id: raw.id,
  title: raw.title,
  type: raw.type,
  country: raw.country,
  location: raw.location,
  event_date: raw.eventDate ?? raw.createdAt?.slice(0, 10) ?? null,
  summary: raw.summary,
  sources: raw.sources ?? [],
  verification: raw.verification
    ? {
        confidence: raw.verification.confidence ?? 0,
        reasoning:
          raw.verification.reasoning ?? 'No verification reasoning provided.',
      }
    : undefined,
  urgency: {
    level: normalizeUrgency(raw.urgency?.level ?? raw.urgencyLevel),
  },
  status: source === 'public' ? 'sent' : STATUS[raw.status ?? 'PENDING_REVIEW'],
  sentAt: toTimestamp(raw.sentAt ?? raw.decidedAt),
})
