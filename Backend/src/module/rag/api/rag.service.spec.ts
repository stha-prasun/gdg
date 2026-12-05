jest.mock('../../disaster/api/agents/clients/groq.client', () => ({
  structuredInvoke: jest.fn(),
}));

import { structuredInvoke } from '../../disaster/api/agents/clients/groq.client';
import { RAG_SOURCE_LABEL } from './constants/rag.constants';
import type { EmbeddingService } from './embeddings/embedding.service';
import type { VectorIndex } from './index/vector-index';
import { RagService } from './rag.service';
import type { RagSearchResult, SafetyAdviceInput } from './types/rag.types';

const structuredInvokeMock = structuredInvoke as jest.MockedFunction<
  typeof structuredInvoke
>;

const input: SafetyAdviceInput = {
  type: 'flood',
  title: 'Flood in Kathmandu',
  summary: 'Rivers are rising after heavy rain.',
  location: 'Kathmandu',
  country: 'Nepal',
};

function buildResult(
  text: string,
  overrides: Partial<RagSearchResult['chunk']> = {},
): RagSearchResult {
  return {
    chunk: {
      id: 'chunk-1',
      text,
      section: 'Flood and Flash Flood',
      phase: 'DURING',
      pageStart: 6,
      pageEnd: 6,
      ...overrides,
    },
    score: 0.9,
  };
}

function buildService() {
  const embeddings = {
    embed: jest.fn().mockResolvedValue([1, 0]),
  };
  const vectorIndex = {
    search: jest.fn(),
  };
  const service = new RagService(
    embeddings as unknown as EmbeddingService,
    vectorIndex as unknown as VectorIndex,
  );

  return { service, embeddings, vectorIndex };
}

describe('RagService', () => {
  const originalRagEnabled = process.env.RAG_ENABLED;

  beforeEach(() => {
    process.env.RAG_ENABLED = 'true';
    structuredInvokeMock.mockReset();
  });

  afterEach(() => {
    if (originalRagEnabled === undefined) {
      delete process.env.RAG_ENABLED;
    } else {
      process.env.RAG_ENABLED = originalRagEnabled;
    }
  });

  it('retrieves DURING chunks and returns structured Groq advice', async () => {
    const { service, embeddings, vectorIndex } = buildService();
    vectorIndex.search.mockResolvedValue([
      buildResult(
        'Move to higher ground immediately. Avoid walking through floodwater.',
      ),
    ]);
    structuredInvokeMock.mockResolvedValue({
      actions: ['Move to higher ground immediately.'],
      found_in_context: true,
      pages: [6, 99],
    });

    const result = await service.getSafetyAdvice(input);

    expect(embeddings.embed).toHaveBeenCalledWith(
      expect.stringContaining('Flood in Kathmandu'),
    );
    expect(vectorIndex.search).toHaveBeenCalledWith([1, 0], {
      topK: 4,
      phase: 'DURING',
      preferredSections: ['Flood and Flash Flood'],
    });
    expect(result).toEqual({
      actions: ['Move to higher ground immediately.'],
      pages: [6],
      source: RAG_SOURCE_LABEL,
      foundInContext: true,
    });
  });

  it('falls back to extractive actions when Groq fails', async () => {
    const { service, vectorIndex } = buildService();
    vectorIndex.search.mockResolvedValue([
      buildResult(
        'Move to higher ground immediately. Avoid walking through floodwater.',
      ),
    ]);
    structuredInvokeMock.mockRejectedValue(new Error('groq down'));

    const result = await service.getSafetyAdvice(input);

    expect(result).toEqual({
      actions: [
        'Move to higher ground immediately.',
        'Avoid walking through floodwater.',
      ],
      pages: [6],
      source: RAG_SOURCE_LABEL,
      foundInContext: false,
    });
  });

  it('uses extractive actions when Groq says the context is insufficient', async () => {
    const { service, vectorIndex } = buildService();
    vectorIndex.search.mockResolvedValue([
      buildResult('Follow official evacuation instructions immediately.'),
    ]);
    structuredInvokeMock.mockResolvedValue({
      actions: ['Invented action from outside knowledge.'],
      found_in_context: false,
      pages: [6],
    });

    const result = await service.getSafetyAdvice(input);

    expect(result).toEqual({
      actions: ['Follow official evacuation instructions immediately.'],
      pages: [6],
      source: RAG_SOURCE_LABEL,
      foundInContext: false,
    });
  });

  it('returns null when RAG is disabled without loading models', async () => {
    process.env.RAG_ENABLED = 'false';
    const { service, embeddings, vectorIndex } = buildService();

    await expect(service.getSafetyAdvice(input)).resolves.toBeNull();
    expect(embeddings.embed).not.toHaveBeenCalled();
    expect(vectorIndex.search).not.toHaveBeenCalled();
  });

  it('returns null when retrieval fails', async () => {
    const { service, vectorIndex } = buildService();
    vectorIndex.search.mockRejectedValue(new Error('index missing'));

    await expect(service.getSafetyAdvice(input)).resolves.toBeNull();
  });

  it('returns null when retrieval returns no chunks', async () => {
    const { service, vectorIndex } = buildService();
    vectorIndex.search.mockResolvedValue([]);

    await expect(service.getSafetyAdvice(input)).resolves.toBeNull();
  });
});
