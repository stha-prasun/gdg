import { Injectable, Logger } from '@nestjs/common';
import {
  BBOX,
  type Country,
  getActiveCountries,
  MAX_AGE_DAYS,
  SEARCH_MODEL,
} from '../constants/disaster.constants';
import { structuredInvoke } from './clients/groq.client';
import { tavilyNews } from './clients/tavily.client';
import { usgsQuakes } from './clients/usgs.client';
import {
  type ExtractionResult,
  extractionResultSchema,
} from './schemas/extracted-event.schema';
import type { CandidateEvent, Quake, Source } from './types';
import {
  eventIsRecent,
  formatTodayUtc,
  parseDate,
  todayUtc,
  tokens,
} from './utils';

@Injectable()
export class SearchDisasterAgent {
  private readonly logger = new Logger(SearchDisasterAgent.name);

  async search(
    countries: Country[] = getActiveCountries(),
  ): Promise<CandidateEvent[]> {
    const quakes: Partial<Record<Country, Quake[]>> = {};

    for (const country of countries) {
      if (country in BBOX) {
        quakes[country] = await usgsQuakes(country);
      }
    }

    const today = formatTodayUtc();
    const candidates: CandidateEvent[] = [];

    for (const country of countries) {
      const results: Source[] = [];
      const seen = new Set<string>();
      const queries = [
        `${country} disaster today`,
        `${country} earthquake flood landslide killed`,
        `${country} cyclone avalanche wildfire heatwave glacier breaking news`,
      ];

      for (const query of queries) {
        for (const source of await tavilyNews(query)) {
          if (source.url && !seen.has(source.url)) {
            seen.add(source.url);
            results.push(source);
          }
        }
      }

      if (results.length === 0) {
        this.logger.warn(`[${country}] no articles returned from search`);
        continue;
      }

      this.logger.log(`[${country}] ${results.length} articles from search`);

      const numbered = results
        .map(
          (source, index) =>
            `[${index}] (${source.domain}, published ${source.published ?? 'unknown'}) ${source.title}\n${source.snippet}`,
        )
        .join('\n\n');

      const prompt = `Today's date is ${today} (UTC). Below are news search results about ${country}.
Extract DISTINCT real NATURAL disaster events in ${country}. Natural means earthquakes, floods, cyclones, storms, landslides, wildfires, heat or cold waves, drought, avalanches, glacial floods, tsunamis, volcanoes, lightning. Industrial accidents, building or warehouse fires, explosions, crashes, terrorism and conflict are NOT natural disasters: set is_natural_disaster to false for them. For each event, set event_date to the day the disaster itself OCCURRED, and set report_type carefully.

IMPORTANT: An article published recently is NOT the same as a recent disaster. Updated death tolls, bodies identified, missing people declared dead, rescue or reconstruction news, funding, protests and risk warnings about an EARLIER disaster must be follow_up, retrospective or forecast_or_risk, not new_event. Only use new_event when the disaster itself happened within the last ${MAX_AGE_DAYS} days.
Ignore opinion pieces and events outside ${country}. Do not invent details; use only what the sources say. If the occurrence date is unclear, set event_date to null. Merge reports of the SAME event into one entry and list every supporting source id, but NEVER merge events that differ in place or date: those are separate entries.

${numbered}`;

      let extracted: ExtractionResult;

      try {
        extracted = await structuredInvoke(
          SEARCH_MODEL,
          extractionResultSchema,
          prompt,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        this.logger.warn(
          `[search] LLM extraction failed for ${country}: ${message}`,
        );
        continue;
      }

      this.logger.log(
        `[${country}] extractor returned ${extracted.events.length} events`,
      );

      for (const event of extracted.events) {
        const candidate: CandidateEvent = {
          title: event.title,
          is_natural_disaster: event.is_natural_disaster,
          type: event.type,
          country: event.country,
          location: event.location,
          event_date: event.event_date,
          report_type: event.report_type,
          summary: event.summary,
          sources: event.source_ids
            .filter((index) => index >= 0 && index < results.length)
            .map((index) => results[index]),
        };

        if (!eventIsRecent(candidate)) {
          this.logger.debug(
            `[skip] ${candidate.title} (natural=${candidate.is_natural_disaster}, type=${candidate.report_type}, event_date=${candidate.event_date ?? 'unknown'})`,
          );
          continue;
        }

        candidate.sources.push(...this.authoritativeSources(candidate, quakes));
        candidates.push(candidate);
      }
    }

    return candidates;
  }

  private authoritativeSources(
    event: CandidateEvent,
    quakes: Partial<Record<Country, Quake[]>>,
  ): Source[] {
    if (event.type !== 'earthquake') {
      return [];
    }

    const text = `${event.title} ${event.summary}`;
    const eventDate = parseDate(event.event_date) ?? todayUtc();
    const magnitudeMatch = text.match(/(?:magnitude|\bM)\s?(\d(?:\.\d)?)/i);
    const reported = magnitudeMatch ? Number(magnitudeMatch[1]) : null;
    const locationTokens = tokens(event.location);

    for (const quake of quakes[event.country] ?? []) {
      const closeInTime =
        Math.abs(quake.time.getTime() - eventDate.getTime()) <=
        2 * 24 * 60 * 60 * 1000;
      const magnitudeMatches =
        reported !== null &&
        quake.mag !== null &&
        Math.abs(quake.mag - reported) <= 0.4;
      const quakeTokens = tokens(quake.place);
      const placeMatches = [...locationTokens].some((token) =>
        quakeTokens.has(token),
      );

      if (closeInTime && (magnitudeMatches || placeMatches)) {
        return [
          {
            url: quake.url,
            domain: 'earthquake.usgs.gov',
            title: `USGS: M${quake.mag} - ${quake.place}`,
            snippet: `USGS recorded M${quake.mag} at ${quake.place} on ${quake.time.toISOString()}`,
            published: quake.time.toISOString(),
          },
        ];
      }
    }

    return [];
  }
}
