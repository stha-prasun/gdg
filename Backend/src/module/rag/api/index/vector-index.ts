import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import {
  RAG_INDEX_VERSION,
  RAG_PREFERRED_SECTION_BONUS,
} from '../constants/rag.constants';
import type { RagIndex, RagPhase, RagSearchResult } from '../types/rag.types';

const DEFAULT_INDEX_PATH = resolve(
  __dirname,
  '../../data/nepal-disaster-guide.index.json',
);

function resolveIndexPath(): string {
  const configured = process.env.RAG_INDEX_PATH?.trim();

  return configured ? resolve(configured) : DEFAULT_INDEX_PATH;
}

function validateIndex(value: unknown): RagIndex {
  if (!value || typeof value !== 'object') {
    throw new Error('RAG index is not an object');
  }

  const index = value as RagIndex;

  if (index.version !== RAG_INDEX_VERSION) {
    throw new Error(`Unsupported RAG index version: ${index.version}`);
  }

  if (
    !Number.isInteger(index.dimensions) ||
    index.dimensions <= 0 ||
    !Array.isArray(index.chunks)
  ) {
    throw new Error('RAG index is missing dimensions or chunks');
  }

  for (const chunk of index.chunks) {
    if (
      !chunk ||
      typeof chunk.text !== 'string' ||
      !Array.isArray(chunk.embedding) ||
      chunk.embedding.length !== index.dimensions
    ) {
      throw new Error('RAG index contains an invalid chunk');
    }
  }

  return index;
}

function dot(left: number[], right: number[]): number {
  let score = 0;

  for (let index = 0; index < left.length; index++) {
    score += left[index] * right[index];
  }

  return score;
}

@Injectable()
export class VectorIndex {
  private readonly logger = new Logger(VectorIndex.name);
  private indexPromise: Promise<RagIndex> | null = null;

  async search(
    query: number[],
    options: {
      topK: number;
      phase?: RagPhase;
      preferredSections?: string[];
    },
  ): Promise<RagSearchResult[]> {
    const index = await this.loadIndex();

    if (query.length !== index.dimensions) {
      throw new Error(
        `Query dimension ${query.length} does not match index dimension ${index.dimensions}`,
      );
    }

    const preferred = new Set(options.preferredSections ?? []);
    const scored = index.chunks
      .filter((chunk) => !options.phase || chunk.phase === options.phase)
      .map((chunk) => ({
        chunk,
        score:
          dot(query, chunk.embedding) +
          (preferred.has(chunk.section) ? RAG_PREFERRED_SECTION_BONUS : 0),
      }))
      .sort((left, right) => right.score - left.score);

    const seen = new Set<string>();
    const results: RagSearchResult[] = [];

    for (const result of scored) {
      const key = result.chunk.text.toLowerCase();

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      results.push(result);

      if (results.length >= options.topK) {
        break;
      }
    }

    return results;
  }

  private async loadIndex(): Promise<RagIndex> {
    if (!this.indexPromise) {
      this.indexPromise = readFile(resolveIndexPath(), 'utf8')
        .then((content) => validateIndex(JSON.parse(content)))
        .catch((error) => {
          this.indexPromise = null;
          this.logger.warn(
            `Failed to load RAG index: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
          throw error;
        });
    }

    return this.indexPromise;
  }
}
