import { TavilySearch } from '@langchain/tavily';
import { Logger } from '@nestjs/common';
import {
  MAX_AGE_DAYS,
  SYNDICATION_DOMAINS,
} from '../../constants/disaster.constants';
import type { Source } from '../types';
import { domainOf } from '../utils';

const logger = new Logger('TavilyClient');

type TimeRange = 'day' | 'week' | 'month';

function resolveTimeRange(): TimeRange {
  if (MAX_AGE_DAYS <= 1) {
    return 'day';
  }

  if (MAX_AGE_DAYS <= 7) {
    return 'week';
  }

  return 'month';
}

interface TavilyRawResult {
  url?: unknown;
  title?: unknown;
  content?: unknown;
  published_date?: unknown;
}

function toSource(result: TavilyRawResult): Source {
  const url = typeof result.url === 'string' ? result.url : '';

  return {
    url,
    domain: domainOf(url),
    title: typeof result.title === 'string' ? result.title : '',
    snippet:
      typeof result.content === 'string' ? result.content.slice(0, 600) : '',
    published:
      typeof result.published_date === 'string' ? result.published_date : null,
  };
}

export async function tavilyNews(
  query: string,
  maxResults = 8,
): Promise<Source[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();

  if (!apiKey) {
    logger.warn('TAVILY_API_KEY is not set; skipping search');
    return [];
  }

  try {
    const tool = new TavilySearch({
      tavilyApiKey: apiKey,
      maxResults,
      topic: 'news',
      timeRange: resolveTimeRange(),
      excludeDomains: Array.from(SYNDICATION_DOMAINS).sort(),
    });

    const response = await tool.invoke({ query });

    if (!response || 'error' in response) {
      if (response && 'error' in response) {
        logger.warn(`Tavily search failed for "${query}": ${response.error}`);
      }

      return [];
    }

    return (response.results ?? []).map((result) =>
      toSource(result as TavilyRawResult),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    logger.warn(`Tavily search failed for "${query}": ${message}`);

    return [];
  }
}
