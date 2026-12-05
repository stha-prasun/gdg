import { RAG_CHUNK_OVERLAP, RAG_CHUNK_SIZE } from '../constants/rag.constants';
import type { RagChunk, RagPage, RagPhase } from '../types/rag.types';

interface RagLine {
  text: string;
  page: number;
}

interface SectionHeading {
  index: number;
  length: number;
}

interface ChunkState {
  counter: number;
}

const DISASTER_SECTIONS = [
  { number: 1, title: 'Earthquake' },
  { number: 2, title: 'Flood and Flash Flood' },
  { number: 3, title: 'Landslide, Debris Flow and Slope Failure' },
  { number: 4, title: 'Urban Waterlogging and Drainage Flooding' },
  { number: 5, title: 'Fire in a Home, Building or Workplace' },
  { number: 6, title: 'Forest Fire and Grassland Fire' },
  { number: 7, title: 'Lightning and Thunderstorm' },
  { number: 8, title: 'Strong Wind, Hailstorm and Severe Storm' },
  { number: 9, title: 'Extreme Heat and Heatwave' },
  { number: 10, title: 'Cold Wave, Hypothermia and Frostbite' },
  { number: 11, title: 'Heavy Snowfall and Avalanche' },
  { number: 12, title: 'Drought and Water Scarcity' },
  {
    number: 13,
    title: 'Epidemic, Pandemic and Infectious Disease Outbreak',
  },
  { number: 14, title: 'Snakebite' },
  { number: 15, title: 'Animal Attack and Wildlife Encounter' },
  {
    number: 16,
    title: 'Industrial Accident, Chemical Spill and Gas Leak',
  },
  { number: 17, title: 'Road Traffic and Transport Accident' },
  { number: 18, title: 'Building Collapse and Structural Failure' },
  { number: 19, title: 'Power Outage and Electrical Emergency' },
  { number: 20, title: 'Food and Water Contamination' },
];

const APPENDIX_TITLES = [
  'Basic emergency first aid: safe actions for bystanders',
  'Special considerations for vulnerable people',
  'Evacuation and shelter guidance',
  'Information quality, misinformation and RAG response rules',
];

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function toLines(pages: RagPage[]): RagLine[] {
  const lines: RagLine[] = [];

  for (const page of pages) {
    for (const rawLine of page.text.split(/\r?\n/)) {
      const text = normalize(rawLine);

      if (!text || text === '■') {
        continue;
      }

      lines.push({ text, page: page.pageNumber });
    }
  }

  return lines;
}

function matchHeadingLength(
  lines: RagLine[],
  index: number,
  expectedTitle: string,
): number {
  const target = normalize(expectedTitle);
  let combined = '';

  for (let extra = 0; extra <= 4 && index + extra < lines.length; extra++) {
    combined = combined
      ? `${combined} ${lines[index + extra].text}`
      : lines[index + extra].text;

    const candidate = normalize(combined);

    if (candidate === target || candidate.startsWith(target)) {
      return extra + 1;
    }

    if (!target.startsWith(candidate)) {
      return 0;
    }
  }

  return 0;
}

function findHeading(
  lines: RagLine[],
  fromIndex: number,
  expectedTitle: string,
): SectionHeading | null {
  for (let index = fromIndex; index < lines.length; index++) {
    const length = matchHeadingLength(lines, index, expectedTitle);

    if (length > 0) {
      return { index, length };
    }
  }

  return null;
}

function overlapTail(text: string): string {
  if (text.length <= RAG_CHUNK_OVERLAP) {
    return text;
  }

  const tail = text.slice(-RAG_CHUNK_OVERLAP);
  const firstSpace = tail.indexOf(' ');

  return firstSpace === -1 ? tail : tail.slice(firstSpace + 1);
}

function splitLongText(text: string): string[] {
  const words = text.split(' ');
  const chunks: string[] = [];
  let current: string[] = [];
  let currentLength = 0;

  for (const word of words) {
    if (
      current.length > 0 &&
      currentLength + 1 + word.length > RAG_CHUNK_SIZE
    ) {
      const chunk = current.join(' ');
      chunks.push(chunk);

      const tail = overlapTail(chunk);
      current = tail ? tail.split(' ') : [];
      currentLength = tail.length;

      if (currentLength + 1 + word.length > RAG_CHUNK_SIZE) {
        current = [];
        currentLength = 0;
      }
    }

    current.push(word);
    currentLength =
      current.length === 1 ? word.length : currentLength + 1 + word.length;
  }

  if (current.length > 0) {
    chunks.push(current.join(' '));
  }

  return chunks;
}

function splitText(text: string): string[] {
  const normalized = normalize(text);

  if (!normalized) {
    return [];
  }

  if (normalized.length <= RAG_CHUNK_SIZE) {
    return [normalized];
  }

  const sentences = normalized
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence.length > 0);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > RAG_CHUNK_SIZE) {
      if (current) {
        chunks.push(current);
        current = '';
      }

      chunks.push(...splitLongText(sentence));
      continue;
    }

    if (!current) {
      current = sentence;
      continue;
    }

    if (current.length + 1 + sentence.length <= RAG_CHUNK_SIZE) {
      current += ` ${sentence}`;
      continue;
    }

    chunks.push(current);

    const tail = overlapTail(current);
    current =
      tail && tail.length + 1 + sentence.length <= RAG_CHUNK_SIZE
        ? `${tail} ${sentence}`
        : sentence;
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function createChunks(
  section: string,
  phase: RagPhase,
  lines: RagLine[],
  state: ChunkState,
): RagChunk[] {
  if (lines.length === 0) {
    return [];
  }

  const text = lines.map((line) => line.text).join('\n');
  const pageStart = lines[0].page;
  const pageEnd = lines[lines.length - 1].page;

  return splitText(text).map((chunkText) => ({
    id: `rag-${++state.counter}`,
    text: chunkText,
    section,
    phase,
    pageStart,
    pageEnd,
  }));
}

function splitDisasterPhases(lines: RagLine[]): Array<[RagPhase, RagLine[]]> {
  const groups = new Map<RagPhase, RagLine[]>();
  let phase: RagPhase = 'OVERVIEW';

  for (const line of lines) {
    if (/^Overview:/i.test(line.text)) {
      phase = 'OVERVIEW';
    } else if (/^BEFORE:/i.test(line.text)) {
      phase = 'BEFORE';
    } else if (/^DURING:/i.test(line.text)) {
      phase = 'DURING';
    } else if (/^AFTER:/i.test(line.text)) {
      phase = 'AFTER';
    } else if (/^Additional notes$/i.test(line.text)) {
      phase = 'ADDITIONAL';
    }

    const group = groups.get(phase) ?? [];
    group.push(line);
    groups.set(phase, group);
  }

  return [...groups.entries()];
}

function splitGeneralPhases(lines: RagLine[]): Array<[RagPhase, RagLine[]]> {
  const groups = new Map<RagPhase, RagLine[]>();
  let phase: RagPhase = 'BEFORE';

  for (const line of lines) {
    if (/^4\. During any emergency$/i.test(line.text)) {
      phase = 'DURING';
    } else if (/^5\. After any emergency$/i.test(line.text)) {
      phase = 'AFTER';
    }

    const group = groups.get(phase) ?? [];
    group.push(line);
    groups.set(phase, group);
  }

  return [...groups.entries()];
}

export function buildRagChunks(pages: RagPage[]): RagChunk[] {
  const lines = toLines(pages);
  const state: ChunkState = { counter: 0 };
  const chunks: RagChunk[] = [];

  const contacts = findHeading(lines, 0, 'Emergency contacts in Nepal');
  const general = findHeading(
    lines,
    0,
    'Universal household and community preparedness',
  );
  const firstDisaster = findHeading(lines, 0, '1. Earthquake');

  if (!firstDisaster) {
    throw new Error('Could not find the first disaster section in the PDF');
  }

  if (contacts && general && contacts.index < general.index) {
    chunks.push(
      ...createChunks(
        'Emergency contacts in Nepal',
        'OVERVIEW',
        lines.slice(contacts.index + contacts.length, general.index),
        state,
      ),
    );
  }

  if (general && general.index < firstDisaster.index) {
    const generalLines = lines.slice(
      general.index + general.length,
      firstDisaster.index,
    );

    for (const [phase, phaseLines] of splitGeneralPhases(generalLines)) {
      chunks.push(
        ...createChunks('General Preparedness', phase, phaseLines, state),
      );
    }
  }

  const headings: Array<SectionHeading & { title: string }> = [];
  let cursor = firstDisaster.index;

  for (const section of DISASTER_SECTIONS) {
    const heading =
      section.number === 1
        ? firstDisaster
        : findHeading(lines, cursor, `${section.number}. ${section.title}`);

    if (!heading) {
      throw new Error(`Could not find section ${section.number} in the PDF`);
    }

    headings.push({ ...heading, title: section.title });
    cursor = heading.index + 1;
  }

  const lastHeading = headings[headings.length - 1];
  const firstAppendix = findHeading(
    lines,
    lastHeading.index + lastHeading.length,
    APPENDIX_TITLES[0],
  );
  const disasterEnd = firstAppendix ? firstAppendix.index : lines.length;

  headings.forEach((heading, index) => {
    const next = headings[index + 1];
    const end = next ? next.index : disasterEnd;
    const sectionLines = lines.slice(heading.index + heading.length, end);

    for (const [phase, phaseLines] of splitDisasterPhases(sectionLines)) {
      chunks.push(...createChunks(heading.title, phase, phaseLines, state));
    }
  });

  let appendixCursor = disasterEnd;

  for (let index = 0; index < APPENDIX_TITLES.length; index++) {
    const title = APPENDIX_TITLES[index];
    const heading = findHeading(lines, appendixCursor, title);

    if (!heading) {
      continue;
    }

    const nextTitle = APPENDIX_TITLES[index + 1];
    const next = nextTitle
      ? findHeading(lines, heading.index + heading.length, nextTitle)
      : null;
    const end = next ? next.index : lines.length;

    chunks.push(
      ...createChunks(
        title,
        'OVERVIEW',
        lines.slice(heading.index + heading.length, end),
        state,
      ),
    );

    appendixCursor = heading.index + heading.length;
  }

  return chunks;
}
