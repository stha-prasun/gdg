import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RagIndex } from '../types/rag.types';
import { VectorIndex } from './vector-index';

function buildIndex(): RagIndex {
  return {
    version: 1,
    model: 'test-model',
    dimensions: 2,
    sourceHash: 'hash',
    chunks: [
      {
        id: 'earthquake',
        text: 'Drop, cover, and hold on.',
        section: 'Earthquake',
        phase: 'DURING',
        pageStart: 1,
        pageEnd: 1,
        embedding: [1, 0],
      },
      {
        id: 'flood',
        text: 'Move to higher ground.',
        section: 'Flood and Flash Flood',
        phase: 'DURING',
        pageStart: 6,
        pageEnd: 6,
        embedding: [1, 0],
      },
      {
        id: 'flood-after',
        text: 'Avoid returning home until it is safe.',
        section: 'Flood and Flash Flood',
        phase: 'AFTER',
        pageStart: 7,
        pageEnd: 7,
        embedding: [1, 0],
      },
    ],
  };
}

describe('VectorIndex', () => {
  const originalIndexPath = process.env.RAG_INDEX_PATH;
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'rag-index-'));
    const indexPath = join(directory, 'index.json');

    await writeFile(indexPath, JSON.stringify(buildIndex()));
    process.env.RAG_INDEX_PATH = indexPath;
  });

  afterEach(async () => {
    if (originalIndexPath === undefined) {
      delete process.env.RAG_INDEX_PATH;
    } else {
      process.env.RAG_INDEX_PATH = originalIndexPath;
    }

    await rm(directory, { recursive: true, force: true });
  });

  it('orders by similarity and applies the preferred section bonus', async () => {
    const index = new VectorIndex();
    const results = await index.search([1, 0], {
      topK: 2,
      phase: 'DURING',
      preferredSections: ['Flood and Flash Flood'],
    });

    expect(results.map((result) => result.chunk.id)).toEqual([
      'flood',
      'earthquake',
    ]);
  });

  it('limits results to the requested top K', async () => {
    const index = new VectorIndex();
    const results = await index.search([1, 0], { topK: 1 });

    expect(results).toHaveLength(1);
    expect(results[0].chunk.id).toBe('earthquake');
  });

  it('filters out other phases', async () => {
    const index = new VectorIndex();
    const results = await index.search([1, 0], {
      topK: 10,
      phase: 'AFTER',
    });

    expect(results.map((result) => result.chunk.id)).toEqual(['flood-after']);
  });

  it('rejects invalid index versions', async () => {
    const indexPath = join(directory, 'invalid.json');
    const invalid = { ...buildIndex(), version: 2 };

    await writeFile(indexPath, JSON.stringify(invalid));
    process.env.RAG_INDEX_PATH = indexPath;

    const index = new VectorIndex();

    await expect(index.search([1, 0], { topK: 1 })).rejects.toThrow(
      'Unsupported RAG index version',
    );
  });

  it('rejects query vectors with the wrong dimensions', async () => {
    const index = new VectorIndex();

    await expect(index.search([1, 0, 0], { topK: 1 })).rejects.toThrow(
      'does not match index dimension',
    );
  });
});
