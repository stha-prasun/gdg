export const RAG_EMBEDDING_MODEL = 'sentence-transformers/all-MiniLM-L6-v2';
export const RAG_GROQ_MODEL = 'openai/gpt-oss-20b';
export const RAG_SOURCE_LABEL = 'Nepal Disaster Safety & Response Guide';
export const RAG_GENERAL_SECTION = 'General Preparedness';
export const RAG_CHUNK_SIZE = 700;
export const RAG_CHUNK_OVERLAP = 80;
export const RAG_INDEX_VERSION = 1;
export const RAG_DEFAULT_TOP_K = 4;
export const RAG_PREFERRED_SECTION_BONUS = 0.08;
export const RAG_SOURCE_PDF_PATH =
  'src/module/rag/data/source/Nepal_Disaster_Safety_and_Response_Guide.pdf';
export const RAG_INDEX_PATH =
  'src/module/rag/data/nepal-disaster-guide.index.json';

export const RAG_SECTION_BY_DISASTER_TYPE: Record<string, string[]> = {
  earthquake: ['Earthquake'],
  flood: ['Flood and Flash Flood', 'Urban Waterlogging and Drainage Flooding'],
  cyclone: ['Strong Wind, Hailstorm and Severe Storm'],
  storm: ['Strong Wind, Hailstorm and Severe Storm'],
  landslide: ['Landslide, Debris Flow and Slope Failure'],
  wildfire: ['Forest Fire and Grassland Fire'],
  heatwave: ['Extreme Heat and Heatwave'],
  cold_wave: ['Cold Wave, Hypothermia and Frostbite'],
  drought: ['Drought and Water Scarcity'],
  avalanche: ['Heavy Snowfall and Avalanche'],
  glacial_lake_outburst: [
    'Flood and Flash Flood',
    'Landslide, Debris Flow and Slope Failure',
  ],
  tsunami: [RAG_GENERAL_SECTION],
  volcanic_eruption: [RAG_GENERAL_SECTION],
  lightning: ['Lightning and Thunderstorm'],
  other_natural: [RAG_GENERAL_SECTION],
};

const URBAN_FLOOD_PATTERN =
  /urban|waterlog|drain|street|sewer|underpass|basement|city/i;

export function isRagEnabled(): boolean {
  return process.env.RAG_ENABLED !== 'false';
}

export function getRagEmbeddingModel(): string {
  return process.env.RAG_EMBEDDING_MODEL?.trim() || RAG_EMBEDDING_MODEL;
}

export function getRagGroqModel(): string {
  return process.env.GROQ_RAG_MODEL?.trim() || RAG_GROQ_MODEL;
}

export function getRagTopK(): number {
  const parsed = Number(process.env.RAG_TOP_K ?? RAG_DEFAULT_TOP_K);

  return Number.isFinite(parsed) && parsed > 0
    ? Math.floor(parsed)
    : RAG_DEFAULT_TOP_K;
}

export function resolvePreferredSections(type: string, text: string): string[] {
  if (type === 'flood' && URBAN_FLOOD_PATTERN.test(text)) {
    return [
      'Urban Waterlogging and Drainage Flooding',
      'Flood and Flash Flood',
    ];
  }

  return RAG_SECTION_BY_DISASTER_TYPE[type] ?? [RAG_GENERAL_SECTION];
}
