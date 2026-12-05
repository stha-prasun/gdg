import {
  MAX_AGE_DAYS,
  SYNDICATION_DOMAINS,
  TRUSTED_DOMAINS,
} from '../constants/disaster.constants';
import type { CandidateEvent } from './types';

export function todayUtc(): Date {
  return new Date();
}

export function formatTodayUtc(): string {
  const now = todayUtc();
  const weekday = now.toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  });

  return `${weekday} ${now.toISOString().slice(0, 10)}`;
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function eventAgeDays(event: {
  event_date: string | null;
}): number | null {
  const parsed = parseDate(event.event_date);

  if (!parsed) {
    return null;
  }

  const today = todayUtc();
  const todayUtcMidnight = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const eventUtcMidnight = Date.UTC(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
  );

  return Math.round(
    (todayUtcMidnight - eventUtcMidnight) / (24 * 60 * 60 * 1000),
  );
}

export function eventIsRecent(event: CandidateEvent): boolean {
  if (!event.is_natural_disaster) {
    return false;
  }

  if (event.report_type !== 'new_event') {
    return false;
  }

  const age = eventAgeDays(event);

  return age !== null && age >= 0 && age <= MAX_AGE_DAYS;
}

export function domainOf(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();

    return host.startsWith('www.') ? host.slice(4) : host;
  } catch {
    return '';
  }
}

export function isTrusted(domain: string): boolean {
  for (const trusted of TRUSTED_DOMAINS) {
    if (domain === trusted || domain.endsWith(`.${trusted}`)) {
      return true;
    }
  }

  return false;
}

export function isSyndication(domain: string): boolean {
  for (const syndication of SYNDICATION_DOMAINS) {
    if (domain === syndication || domain.endsWith(`.${syndication}`)) {
      return true;
    }
  }

  return false;
}

export function tokens(text: string): Set<string> {
  const matches = text.toLowerCase().match(/[a-z]{4,}/g) ?? [];

  return new Set(matches);
}

export function maxLevel(
  left: string,
  right: string,
  rank: Record<string, number>,
): string {
  return (rank[left] ?? 0) >= (rank[right] ?? 0) ? left : right;
}
