export type RagPhase =
  | 'OVERVIEW'
  | 'BEFORE'
  | 'DURING'
  | 'AFTER'
  | 'ADDITIONAL';

export interface RagPage {
  pageNumber: number;
  text: string;
}

export interface RagChunk {
  id: string;
  text: string;
  section: string;
  phase: RagPhase;
  pageStart: number;
  pageEnd: number;
}

export interface RagIndexChunk extends RagChunk {
  embedding: number[];
}

export interface RagIndex {
  version: 1;
  model: string;
  dimensions: number;
  sourceHash: string;
  chunks: RagIndexChunk[];
}
