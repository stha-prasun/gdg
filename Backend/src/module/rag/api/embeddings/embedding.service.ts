import {
  type FeatureExtractionPipeline,
  pipeline,
} from '@huggingface/transformers';
import { Injectable } from '@nestjs/common';
import { getRagEmbeddingModel } from '../constants/rag.constants';

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    const device = (process.env.RAG_DEVICE ?? 'cpu') as 'cpu';

    extractorPromise = pipeline('feature-extraction', getRagEmbeddingModel(), {
      device,
    }).catch((error) => {
      extractorPromise = null;
      throw error;
    }) as Promise<FeatureExtractionPipeline>;
  }

  return extractorPromise;
}

@Injectable()
export class EmbeddingService {
  async embed(text: string): Promise<number[]> {
    const extractor = await getExtractor();
    const output = await extractor(text, {
      pooling: 'mean',
      normalize: true,
    });
    const value = output.tolist() as number[] | number[][];

    return Array.isArray(value[0])
      ? (value as number[][])[0]
      : (value as number[]);
  }
}
