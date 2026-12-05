import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from '@huggingface/transformers';
import {
  RAG_EMBEDDING_MODEL,
  RAG_INDEX_PATH,
  RAG_INDEX_VERSION,
  RAG_SOURCE_PDF_PATH,
} from '../src/module/rag/api/constants/rag.constants';
import { buildRagChunks } from '../src/module/rag/api/ingest/chunker';
import { loadPdfPages } from '../src/module/rag/api/ingest/pdf-loader';
import type {
  RagIndex,
  RagIndexChunk,
} from '../src/module/rag/api/types/rag.types';

const EMBEDDING_BATCH_SIZE = 16;

async function main(): Promise<void> {
  const sourcePath = resolve(process.cwd(), RAG_SOURCE_PDF_PATH);
  const indexPath = resolve(process.cwd(), RAG_INDEX_PATH);
  const model = process.env.RAG_EMBEDDING_MODEL ?? RAG_EMBEDDING_MODEL;
  const device = (process.env.RAG_DEVICE ?? 'cpu') as 'cpu';

  const source = await readFile(sourcePath);
  const sourceHash = createHash('sha256').update(source).digest('hex');
  const pages = await loadPdfPages(sourcePath);
  const chunks = buildRagChunks(pages);

  if (chunks.length === 0) {
    throw new Error('No RAG chunks were produced from the source PDF');
  }

  console.log(`Extracted ${pages.length} pages -> ${chunks.length} chunks`);

  const extractor = await pipeline('feature-extraction', model, { device });
  const indexChunks: RagIndexChunk[] = [];
  let dimensions = 0;

  for (let start = 0; start < chunks.length; start += EMBEDDING_BATCH_SIZE) {
    const batch = chunks.slice(start, start + EMBEDDING_BATCH_SIZE);
    const output = await extractor(
      batch.map((chunk) => chunk.text),
      {
        pooling: 'mean',
        normalize: true,
      },
    );
    const vectors = output.tolist() as number[][];

    if (vectors.length !== batch.length) {
      throw new Error(
        `Embedding batch mismatch: expected ${batch.length}, got ${vectors.length}`,
      );
    }

    vectors.forEach((embedding, index) => {
      if (dimensions === 0) {
        dimensions = embedding.length;
      } else if (embedding.length !== dimensions) {
        throw new Error('Embedding dimensions are inconsistent');
      }

      indexChunks.push({ ...batch[index], embedding });
    });

    const completed = Math.min(start + EMBEDDING_BATCH_SIZE, chunks.length);
    process.stdout.write(`\rEmbedded ${completed}/${chunks.length}`);
  }

  process.stdout.write('\n');

  const index: RagIndex = {
    version: RAG_INDEX_VERSION,
    model,
    dimensions,
    sourceHash,
    chunks: indexChunks,
  };

  await writeFile(indexPath, JSON.stringify(index), 'utf8');

  console.log(`Chunks: ${index.chunks.length}`);
  console.log(`Dimensions: ${index.dimensions}`);
  console.log(`Source hash: ${index.sourceHash}`);
  console.log(`Index: ${indexPath}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
