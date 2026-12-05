import { LEVEL_RANK, MAX_AGE_DAYS } from '../constants/disaster.constants';
import type { CandidateEvent } from './types';
import {
  domainOf,
  eventAgeDays,
  eventIsRecent,
  formatTodayUtc,
  isSyndication,
  isTrusted,
  maxLevel,
  parseDate,
  tokens,
} from './utils';

function daysAgoIso(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);

  return date.toISOString().slice(0, 10);
}

function buildCandidate(
  overrides: Partial<CandidateEvent> = {},
): CandidateEvent {
  return {
    title: 'Flood in Kathmandu',
    is_natural_disaster: true,
    type: 'flood',
    country: 'Nepal',
    location: 'Kathmandu',
    event_date: daysAgoIso(1),
    report_type: 'new_event',
    summary: 'Heavy rainfall caused flooding.',
    sources: [],
    ...overrides,
  };
}

describe('disaster agent utils', () => {
  describe('parseDate', () => {
    it('parses ISO dates', () => {
      expect(parseDate('2026-12-05')?.toISOString()).toBe(
        '2026-12-05T00:00:00.000Z',
      );
    });

    it('returns null for missing or invalid values', () => {
      expect(parseDate(null)).toBeNull();
      expect(parseDate(undefined)).toBeNull();
      expect(parseDate('')).toBeNull();
      expect(parseDate('not-a-date')).toBeNull();
    });
  });

  describe('eventAgeDays', () => {
    it('counts whole UTC days', () => {
      expect(eventAgeDays({ event_date: daysAgoIso(2) })).toBe(2);
    });

    it('returns null without a valid date', () => {
      expect(eventAgeDays({ event_date: null })).toBeNull();
      expect(eventAgeDays({ event_date: 'invalid' })).toBeNull();
    });
  });

  describe('eventIsRecent', () => {
    it('accepts recent natural new events', () => {
      expect(eventIsRecent(buildCandidate())).toBe(true);
    });

    it('rejects non-natural events', () => {
      expect(
        eventIsRecent(buildCandidate({ is_natural_disaster: false })),
      ).toBe(false);
    });

    it('rejects non-new reports', () => {
      expect(eventIsRecent(buildCandidate({ report_type: 'follow_up' }))).toBe(
        false,
      );
    });

    it('rejects events older than the window', () => {
      expect(
        eventIsRecent(
          buildCandidate({ event_date: daysAgoIso(MAX_AGE_DAYS + 1) }),
        ),
      ).toBe(false);
    });

    it('rejects future and missing dates', () => {
      expect(
        eventIsRecent(buildCandidate({ event_date: daysAgoIso(-1) })),
      ).toBe(false);
      expect(eventIsRecent(buildCandidate({ event_date: null }))).toBe(false);
    });
  });

  describe('domainOf', () => {
    it('normalizes hostnames', () => {
      expect(domainOf('https://www.Example.com/path')).toBe('example.com');
      expect(domainOf('https://news.bbc.co.uk/story')).toBe('news.bbc.co.uk');
    });

    it('returns an empty string for invalid URLs', () => {
      expect(domainOf('not a url')).toBe('');
    });
  });

  describe('trusted and syndication checks', () => {
    it('matches trusted domains and subdomains only', () => {
      expect(isTrusted('bbc.com')).toBe(true);
      expect(isTrusted('news.bbc.co.uk')).toBe(true);
      expect(isTrusted('evilbbc.com')).toBe(false);
    });

    it('matches syndication domains and subdomains', () => {
      expect(isSyndication('facebook.com')).toBe(true);
      expect(isSyndication('m.facebook.com')).toBe(true);
      expect(isSyndication('notfacebook.com')).toBe(false);
    });
  });

  describe('tokens', () => {
    it('extracts lowercase words of at least four letters', () => {
      expect([...tokens('Flood hits Kathmandu valley')]).toEqual([
        'flood',
        'hits',
        'kathmandu',
        'valley',
      ]);
    });
  });

  describe('maxLevel', () => {
    it('returns the higher ranked level', () => {
      expect(maxLevel('moderate', 'high', LEVEL_RANK)).toBe('high');
      expect(maxLevel('critical', 'high', LEVEL_RANK)).toBe('critical');
    });

    it('keeps the left value on ties', () => {
      expect(maxLevel('high', 'high', LEVEL_RANK)).toBe('high');
    });
  });

  describe('formatTodayUtc', () => {
    it('formats a weekday and ISO date', () => {
      expect(formatTodayUtc()).toMatch(/^[A-Za-z]+ \d{4}-\d{2}-\d{2}$/);
    });
  });
});
