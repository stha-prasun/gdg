import type { RagPage, RagPhase } from '../types/rag.types';
import { buildRagChunks } from './chunker';

const SECTION_TITLES = [
  'Flood and Flash Flood',
  'Landslide, Debris Flow and Slope Failure',
  'Urban Waterlogging and Drainage Flooding',
  'Fire in a Home, Building or Workplace',
  'Forest Fire and Grassland Fire',
  'Lightning and Thunderstorm',
  'Strong Wind, Hailstorm and Severe Storm',
  'Extreme Heat and Heatwave',
  'Cold Wave, Hypothermia and Frostbite',
  'Heavy Snowfall and Avalanche',
  'Drought and Water Scarcity',
  'Epidemic, Pandemic and Infectious Disease Outbreak',
  'Snakebite',
  'Animal Attack and Wildlife Encounter',
  'Industrial Accident, Chemical Spill and Gas Leak',
  'Road Traffic and Transport Accident',
  'Building Collapse and Structural Failure',
  'Power Outage and Electrical Emergency',
  'Food and Water Contamination',
];

const PHASES: RagPhase[] = [
  'OVERVIEW',
  'BEFORE',
  'DURING',
  'AFTER',
  'ADDITIONAL',
];

function buildPages(): RagPage[] {
  const pageOne = [
    '1. Earthquake',
    'Overview: Earthquake hazards',
    'BEFORE: Reduce risk and prepare',
    'Prepare an emergency kit and secure heavy furniture.',
    'DURING: Immediate protective actions',
    'Drop, cover, and hold on.',
  ].join('\n');
  const pageTwoLines = [
    'AFTER: Recovery and ongoing safety',
    'Check for injuries and damage.',
    'Additional notes',
    'Aftershocks may continue.',
  ];

  SECTION_TITLES.forEach((title, index) => {
    pageTwoLines.push(
      `${index + 2}. ${title}`,
      'Overview: Local hazard.',
      'DURING: Immediate protective actions',
      'Follow official instructions.',
    );
  });

  return [
    { pageNumber: 1, text: pageOne },
    { pageNumber: 2, text: pageTwoLines.join('\n') },
  ];
}

describe('buildRagChunks', () => {
  it('detects section and phase boundaries', () => {
    const chunks = buildRagChunks(buildPages());
    const earthquake = chunks.filter((chunk) => chunk.section === 'Earthquake');

    expect(new Set(earthquake.map((chunk) => chunk.phase))).toEqual(
      new Set(PHASES),
    );
    expect(
      chunks.some(
        (chunk) =>
          chunk.section === 'Flood and Flash Flood' && chunk.phase === 'DURING',
      ),
    ).toBe(true);
  });

  it('never mixes content from different phases', () => {
    const chunks = buildRagChunks(buildPages());
    const during = chunks.find(
      (chunk) =>
        chunk.section === 'Earthquake' &&
        chunk.phase === 'DURING' &&
        chunk.text.includes('Drop, cover'),
    );
    const before = chunks.find(
      (chunk) =>
        chunk.section === 'Earthquake' &&
        chunk.phase === 'BEFORE' &&
        chunk.text.includes('Prepare an emergency kit'),
    );

    expect(during?.text).not.toContain('Prepare an emergency kit');
    expect(before?.text).not.toContain('Drop, cover');
  });

  it('preserves page metadata and unique chunk ids', () => {
    const chunks = buildRagChunks(buildPages());
    const after = chunks.find(
      (chunk) => chunk.section === 'Earthquake' && chunk.phase === 'AFTER',
    );

    expect(after).toMatchObject({ pageStart: 2, pageEnd: 2 });
    expect(new Set(chunks.map((chunk) => chunk.id)).size).toBe(chunks.length);
    expect(chunks.every((chunk) => chunk.pageStart <= chunk.pageEnd)).toBe(
      true,
    );
  });
});
