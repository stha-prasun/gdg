export type Urgency = 'moderate' | 'high' | 'critical'

export type Status = 'pending' | 'sent' | 'held'

export interface Source {
  domain: string
  title?: string
}

export interface Disaster {
  id: number
  title: string
  type: string
  country: string
  location: string
  event_date: string
  summary: string
  sources: Source[]
  verification: { confidence: number; reasoning: string }
  urgency: { level: Urgency }
  status: Status
  sentAt?: number
}
