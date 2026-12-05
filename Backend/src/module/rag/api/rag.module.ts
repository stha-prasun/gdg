import { Module } from '@nestjs/common';
import { EmbeddingService } from './embeddings/embedding.service';
import { VectorIndex } from './index/vector-index';
import { RagService } from './rag.service';

@Module({
  providers: [EmbeddingService, VectorIndex, RagService],
  exports: [RagService],
})
export class RagModule {}
