import { pipeline } from '@huggingface/transformers';
import { LABEL_TO_LEVEL } from '../constants/disaster.constants';
import { ClassifyUrgencyAgent } from './classify-urgency.agent';
import type { VerifiedEvent } from './types';

jest.mock('@huggingface/transformers', () => ({
  pipeline: jest.fn(),
}));

const pipelineMock = pipeline as unknown as jest.Mock;
const classifier = jest.fn();

function buildEvent(overrides: Partial<VerifiedEvent> = {}): VerifiedEvent {
  return {
    title: 'Flood in Kathmandu',
    is_natural_disaster: true,
    type: 'flood',
    country: 'Nepal',
    location: 'Kathmandu',
    event_date: '2026-12-05',
    report_type: 'new_event',
    summary: 'Heavy rainfall caused flooding.',
    sources: [
      {
        url: 'https://example.com/report',
        domain: 'example.com',
        title: 'Report',
        snippet: 'Snippet',
        published: '2026-12-05',
      },
    ],
    verification: {
      verified: true,
      layer1: {
        distinct_domains: 2,
        has_trusted: true,
        event_age_days: 0,
        latest_report_age_hours: 1,
        fresh: true,
      },
      reasoning: 'Multiple sources agree.',
    },
    ...overrides,
  };
}

function modelResult(
  level: 'moderate' | 'high' | 'critical',
  score = 0.9,
): { sequence: string; labels: string[]; scores: number[] } {
  const allLabels = Object.keys(LABEL_TO_LEVEL);
  const selected = allLabels.find((label) => LABEL_TO_LEVEL[label] === level);
  const rest = allLabels.filter((label) => label !== selected);
  const labels = [selected as string, ...rest];
  const scores = [score, ...rest.map(() => (1 - score) / rest.length)];

  return { sequence: 'text', labels, scores };
}

describe('ClassifyUrgencyAgent', () => {
  let agent: ClassifyUrgencyAgent;

  beforeAll(() => {
    pipelineMock.mockResolvedValue(classifier);
  });

  beforeEach(() => {
    agent = new ClassifyUrgencyAgent();
    classifier.mockReset();
  });

  it('maps the top model label to an urgency level', async () => {
    classifier.mockResolvedValue(modelResult('moderate', 0.8));

    const result = await agent.classify(buildEvent());

    expect(result.urgency.level).toBe('moderate');
    expect(result.urgency.model_level).toBe('moderate');
    expect(result.urgency.overridden).toBe(false);
    expect(result.urgency.model_score).toBe(0.8);
    expect(result.urgency.all_scores.moderate).toBe(0.8);
  });

  it('raises an earthquake to critical at magnitude 7.5 or higher', async () => {
    classifier.mockResolvedValue(modelResult('moderate', 0.6));

    const result = await agent.classify(
      buildEvent({
        type: 'earthquake',
        title: 'Magnitude 7.6 earthquake strikes Nepal',
      }),
    );

    expect(result.urgency.level).toBe('critical');
    expect(result.urgency.model_level).toBe('moderate');
    expect(result.urgency.overridden).toBe(true);
    expect(result.urgency.override_reasons).toContain('M7.6 earthquake');
  });

  it('raises an earthquake to high at magnitude 7.0 or higher', async () => {
    classifier.mockResolvedValue(modelResult('moderate', 0.6));

    const result = await agent.classify(
      buildEvent({
        type: 'earthquake',
        title: 'Magnitude 7.1 earthquake strikes Nepal',
      }),
    );

    expect(result.urgency.level).toBe('high');
    expect(result.urgency.override_reasons).toContain('M7.1 earthquake');
  });

  it('raises urgency when 100 or more deaths are reported', async () => {
    classifier.mockResolvedValue(modelResult('moderate', 0.6));

    const result = await agent.classify(
      buildEvent({
        summary: 'At least 150 people were killed in the floods.',
      }),
    );

    expect(result.urgency.level).toBe('critical');
    expect(result.urgency.override_reasons).toContain('150 deaths reported');
  });

  it('raises urgency when 10 or more deaths are reported', async () => {
    classifier.mockResolvedValue(modelResult('moderate', 0.6));

    const result = await agent.classify(
      buildEvent({ summary: 'Reports say 25 people were killed.' }),
    );

    expect(result.urgency.level).toBe('high');
    expect(result.urgency.override_reasons).toContain('25 deaths reported');
  });

  it('keeps the higher model level when it exceeds the floor', async () => {
    classifier.mockResolvedValue(modelResult('critical', 0.95));

    const result = await agent.classify(buildEvent());

    expect(result.urgency.level).toBe('critical');
    expect(result.urgency.model_level).toBe('critical');
    expect(result.urgency.overridden).toBe(false);
  });

  it('uses the first result when the classifier returns an array', async () => {
    classifier.mockResolvedValue([modelResult('high', 0.7)]);

    const result = await agent.classify(buildEvent());

    expect(result.urgency.level).toBe('high');
  });

  it('rejects when the classifier returns no labels', async () => {
    classifier.mockResolvedValue({ sequence: 'text', labels: [], scores: [] });

    await expect(agent.classify(buildEvent())).rejects.toThrow(
      'NLI classifier returned no labels',
    );
  });

  it('rejects when the classifier returns an unknown label', async () => {
    classifier.mockResolvedValue({
      sequence: 'text',
      labels: ['not a known label'],
      scores: [0.9],
    });

    await expect(agent.classify(buildEvent())).rejects.toThrow(
      'Unknown NLI label: not a known label',
    );
  });
});
