export type MailKindValue =
  | 'ADMIN_ALERT'
  | 'CITIZEN_ALERT'
  | 'SUBSCRIBE_CONFIRM';

export interface MailSource {
  url: string;
  domain: string;
  title: string;
  snippet?: string | null;
  published?: string | null;
}

export interface MailDisaster {
  id: string;
  title: string;
  type: string;
  country: string;
  location: string;
  eventDate: Date | null;
  summary: string;
  safetyAdvice?: {
    actions: string[];
    pages: number[];
    source: string;
  } | null;
  urgencyLevel: string;
  urgency?: {
    level?: string;
    override_reasons?: string[];
  } | null;
  verification?: {
    confidence?: number;
    reasoning?: string;
  } | null;
  sources: MailSource[];
}

export interface MailSubscriber {
  id: string;
  email: string;
  unsubscribeToken: string;
  confirmToken?: string | null;
}

export interface MailJobData {
  kind: MailKindValue;
  to: string;
  subject: string;
  html: string;
  text: string;
  disasterId?: string;
  subscriberId?: string;
}
