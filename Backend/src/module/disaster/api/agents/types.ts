import type {
  Country,
  UrgencyLevelValue,
} from '../constants/disaster.constants';
import type {
  DisasterTypeValue,
  ReportTypeValue,
} from './schemas/extracted-event.schema';

export interface Source {
  url: string;
  domain: string;
  title: string;
  snippet: string;
  published: string | null;
}

export interface CandidateEvent {
  title: string;
  is_natural_disaster: boolean;
  type: DisasterTypeValue;
  country: Country;
  location: string;
  event_date: string | null;
  report_type: ReportTypeValue;
  summary: string;
  sources: Source[];
}

export interface Quake {
  mag: number | null;
  place: string;
  time: Date;
  url: string;
}

export interface Layer1Checks {
  distinct_domains: number;
  has_trusted: boolean;
  event_age_days: number | null;
  latest_report_age_hours: number | null;
  fresh: boolean;
}

export interface VerificationResult {
  verified: boolean;
  layer1: Layer1Checks;
  confidence?: number;
  same_event?: boolean;
  occurred_within_window?: boolean;
  conflicts?: string[];
  reasoning?: string;
  used_extra_search?: boolean;
  reason?: string;
}

export interface VerifiedEvent extends CandidateEvent {
  verification: VerificationResult;
}

export interface UrgencyResult {
  level: UrgencyLevelValue;
  model_level: UrgencyLevelValue;
  model_score: number;
  all_scores: Record<string, number>;
  overridden: boolean;
  override_reasons: string[];
}

export interface ClassifiedEvent extends VerifiedEvent {
  urgency: UrgencyResult;
}
