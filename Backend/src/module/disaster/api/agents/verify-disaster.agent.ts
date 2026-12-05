import { Injectable, Logger } from '@nestjs/common';
import {
  BORDERLINE_LOW,
  CONFIDENCE_THRESHOLD,
  MAX_AGE_DAYS,
  MIN_DISTINCT_DOMAINS,
  VERIFY_MODEL,
} from '../constants/disaster.constants';
import { structuredInvoke } from './clients/groq.client';
import { tavilyNews } from './clients/tavily.client';
import {
  type JudgeResult,
  judgeResultSchema,
} from './schemas/judge-result.schema';
import type {
  CandidateEvent,
  Layer1Checks,
  VerificationResult,
  VerifiedEvent,
} from './types';
import {
  eventAgeDays,
  formatTodayUtc,
  isSyndication,
  isTrusted,
  parseDate,
  todayUtc,
} from './utils';

@Injectable()
export class VerifyDisasterAgent {
  private readonly logger = new Logger(VerifyDisasterAgent.name);

  async verify(event: CandidateEvent): Promise<VerifiedEvent> {
    const working: CandidateEvent = {
      ...event,
      sources: [...event.sources],
    };
    let layer1 = this.layer1Checks(working);

    if (!layer1.fresh || working.sources.length === 0) {
      return {
        ...working,
        verification: {
          verified: false,
          layer1,
          reason:
            'disaster not within the recent window, not a new event, or no sources',
        },
      };
    }

    let judge: JudgeResult;

    try {
      judge = await this.layer2Judge(working);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.warn(`judge failed for "${working.title}": ${message}`);

      return {
        ...working,
        verification: {
          verified: false,
          layer1,
          reason: `judge failed: ${message}`,
        },
      };
    }

    const borderline =
      (this.isBorderlineConfidence(judge.confidence) ||
        layer1.distinct_domains < MIN_DISTINCT_DOMAINS ||
        !layer1.has_trusted) &&
      judge.same_event &&
      judge.occurred_within_window;

    if (borderline) {
      const extra = await tavilyNews(
        `${working.title} ${working.location} ${working.country}`,
        6,
      );
      const known = new Set(working.sources.map((source) => source.url));

      working.sources.push(
        ...extra.filter((source) => source.url && !known.has(source.url)),
      );

      layer1 = this.layer1Checks(working);

      try {
        judge = await this.layer2Judge(working);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        this.logger.warn(
          `extra judge failed for "${working.title}": ${message}`,
        );
      }
    }

    const verified =
      judge.same_event &&
      judge.occurred_within_window &&
      layer1.fresh &&
      layer1.distinct_domains >= MIN_DISTINCT_DOMAINS &&
      layer1.has_trusted &&
      judge.confidence > CONFIDENCE_THRESHOLD;

    const verification: VerificationResult = {
      verified,
      layer1,
      confidence: judge.confidence,
      same_event: judge.same_event,
      occurred_within_window: judge.occurred_within_window,
      conflicts: judge.conflicts,
      reasoning: judge.reasoning,
      used_extra_search: borderline,
    };

    return { ...working, verification };
  }

  private layer1Checks(event: CandidateEvent): Layer1Checks {
    const domains = new Set(
      event.sources
        .filter((source) => source.domain && !isSyndication(source.domain))
        .map((source) => source.domain),
    );
    const hasTrusted = [...domains].some((domain) => isTrusted(domain));
    const ageDays = eventAgeDays(event);
    const fresh =
      event.report_type === 'new_event' &&
      ageDays !== null &&
      ageDays >= 0 &&
      ageDays <= MAX_AGE_DAYS;

    const reportDates = event.sources
      .map((source) => parseDate(source.published))
      .filter((date): date is Date => date !== null);
    const latestReportAgeHours =
      reportDates.length > 0
        ? Math.round(
            ((todayUtc().getTime() -
              Math.max(...reportDates.map((date) => date.getTime()))) /
              (60 * 60 * 1000)) *
              10,
          ) / 10
        : null;

    return {
      distinct_domains: domains.size,
      has_trusted: hasTrusted,
      event_age_days: ageDays,
      latest_report_age_hours: latestReportAgeHours,
      fresh,
    };
  }

  private async layer2Judge(event: CandidateEvent): Promise<JudgeResult> {
    const sources = event.sources
      .map(
        (source, index) =>
          `[${index}] ${source.domain} | published ${source.published ?? 'unknown'} | ${source.title}\n${source.snippet}`,
      )
      .join('\n\n');

    const prompt = `Today's date is ${formatTodayUtc()} (UTC). You are a skeptical fact-checking judge. A claim about a disaster was extracted by another system. Using ONLY the sources below, decide:
1) same_event: do multiple independent sources describe the same real event as the claim?
2) occurred_within_window: did the disaster ITSELF occur within the last ${MAX_AGE_DAYS} days? Recent articles about an older disaster (updated toll, identification of victims, recovery, funding, anniversaries) mean this is FALSE.
Lower the confidence if sources disagree on location, date, or casualty numbers, if all reports trace back to one outlet, or if the claim has details the sources do not support.

CLAIM:
Title: ${event.title}
Type: ${event.type}
Country: ${event.country}
Location: ${event.location}
Claimed event date: ${event.event_date ?? 'unknown'}
Summary: ${event.summary}

SOURCES:
${sources}`;

    return structuredInvoke(VERIFY_MODEL, judgeResultSchema, prompt);
  }

  private isBorderlineConfidence(confidence: number): boolean {
    return confidence >= BORDERLINE_LOW && confidence <= CONFIDENCE_THRESHOLD;
  }
}
