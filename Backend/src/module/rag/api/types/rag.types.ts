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

export interface RagSearchResult {
  chunk: RagChunk;
  score: number;
}

export interface SafetyAdviceInput {
  type: string;
  title: string;
  summary: string;
  location: string;
  country: string;
}

export interface SafetyAdvice {
  actions: string[];
  pages: number[];
  source: string;
  foundInContext: boolean;
}
