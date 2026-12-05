import { Inject, Injectable, Logger } from '@nestjs/common';
import { structuredInvoke } from '../../disaster/api/agents/clients/groq.client';
import {
  getRagGroqModel,
  getRagTopK,
  isRagEnabled,
  RAG_SOURCE_LABEL,
  resolvePreferredSections,
} from './constants/rag.constants';
import { EmbeddingService } from './embeddings/embedding.service';
import { VectorIndex } from './index/vector-index';
import { safetyAdviceSchema } from './schemas/safety-advice.schema';
import type {
  RagSearchResult,
  SafetyAdvice,
  SafetyAdviceInput,
} from './types/rag.types';

const MAX_ACTIONS = 5;
const MIN_ACTION_LENGTH = 18;
const MAX_ACTION_LENGTH = 260;

function cleanAction(value: string): string {
  return value
    .replace(/^\s*(?:[-*]|\d+[.)])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeActions(values: string[]): string[] {
  const actions: string[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    const cleaned = cleanAction(value);
    const key = cleaned.toLowerCase();

    if (
      cleaned.length < MIN_ACTION_LENGTH ||
      cleaned.length > MAX_ACTION_LENGTH ||
      seen.has(key)
    ) {
      continue;
    }

    seen.add(key);
    actions.push(cleaned);

    if (actions.length >= MAX_ACTIONS) {
      break;
    }
  }

  return actions;
}

function uniquePages(results: RagSearchResult[]): number[] {
  const pages = new Set<number>();

  for (const result of results) {
    for (
      let page = result.chunk.pageStart;
      page <= result.chunk.pageEnd;
      page++
    ) {
      pages.add(page);
    }
  }

  return [...pages].sort((left, right) => left - right);
}

function extractActions(results: RagSearchResult[]): string[] {
  const actions: string[] = [];
  const seen = new Set<string>();

  for (const result of results) {
    const text = result.chunk.text
      .replace(/^DURING:\s*Immediate protective actions\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    const sentences = text.split(/(?<=[.!?])\s+/);

    for (const sentence of sentences) {
      const cleaned = cleanAction(sentence);
      const key = cleaned.toLowerCase();

      if (
        cleaned.length < MIN_ACTION_LENGTH ||
        cleaned.length > MAX_ACTION_LENGTH ||
        /^(search terms|overview|critical warning|additional notes|before|during|after)\b/i.test(
          cleaned,
        ) ||
        seen.has(key)
      ) {
        continue;
      }

      seen.add(key);
      actions.push(cleaned);

      if (actions.length >= MAX_ACTIONS) {
        return actions;
      }
    }
  }

  return actions;
}

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(
    @Inject(EmbeddingService)
    private readonly embeddings: EmbeddingService,
    @Inject(VectorIndex) private readonly vectorIndex: VectorIndex,
  ) {}

  async getSafetyAdvice(
    input: SafetyAdviceInput,
  ): Promise<SafetyAdvice | null> {
    if (!isRagEnabled()) {
      return null;
    }

    try {
      const query = [
        input.title,
        input.type,
        input.summary,
        input.location,
        input.country,
      ]
        .filter((value) => value.trim().length > 0)
        .join(' ')
        .slice(0, 1500);
      const embedding = await this.embeddings.embed(query);
      const preferredSections = resolvePreferredSections(
        input.type,
        `${input.title} ${input.summary} ${input.location}`,
      );
      const results = await this.vectorIndex.search(embedding, {
        topK: getRagTopK(),
        phase: 'DURING',
        preferredSections,
      });

      if (results.length === 0) {
        return null;
      }

      const retrievedPages = uniquePages(results);
      const context = results
        .map(
          (result, index) =>
            `[${index + 1}] Section: ${result.chunk.section} | Pages ${result.chunk.pageStart}-${result.chunk.pageEnd}\n${result.chunk.text}`,
        )
        .join('\n\n');

      try {
        const answer = await structuredInvoke(
          getRagGroqModel(),
          safetyAdviceSchema,
          this.buildPrompt(input, context),
        );
        const actions = normalizeActions(answer.actions);

        if (answer.found_in_context && actions.length > 0) {
          const pages = answer.pages
            .filter((page) => retrievedPages.includes(page))
            .sort((left, right) => left - right);

          return {
            actions,
            pages: pages.length > 0 ? pages : retrievedPages,
            source: RAG_SOURCE_LABEL,
            foundInContext: true,
          };
        }
      } catch (error) {
        this.logger.warn(
          `Safety advice generation failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }

      const fallbackActions = extractActions(results);

      if (fallbackActions.length === 0) {
        return null;
      }

      return {
        actions: fallbackActions,
        pages: retrievedPages,
        source: RAG_SOURCE_LABEL,
        foundInContext: false,
      };
    } catch (error) {
      this.logger.warn(
        `RAG safety advice unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return null;
    }
  }

  private buildPrompt(input: SafetyAdviceInput, context: string): string {
    const countryRule =
      input.country === 'Nepal'
        ? 'Use only emergency numbers that appear in the context. Do not invent phone numbers.'
        : 'Do not include Nepal-specific emergency numbers. Tell the reader to call local emergency services.';

    return `You are a disaster-safety assistant writing a short citizen alert.

Disaster type: ${input.type}
Title: ${input.title}
Country: ${input.country}
Location: ${input.location}
Summary: ${input.summary}

Use ONLY the context below. Do not use outside knowledge.

Rules:
- Return 3 to 5 short imperative actions.
- Put the most immediate life-safety action first.
- ${countryRule}
- Do not diagnose medical conditions.
- Do not invent shelters, evacuation centres, rescue availability, phone numbers, road status, or safe distances.
- Do not recommend entering floodwater, entering collapsed buildings, approaching chemical releases, or handling live electrical wires.
- Distinguish general guidance from official orders and tell the reader to follow local authorities.
- If the context does not contain usable safety actions, set found_in_context to false.

Context:
${context}`;
  }
}
