import {
  pipeline,
  type ZeroShotClassificationPipeline,
} from '@huggingface/transformers';
import { Injectable, Logger } from '@nestjs/common';
import {
  LABEL_TO_LEVEL,
  LEVEL_RANK,
  NLI_MODEL,
  type UrgencyLevelValue,
} from '../constants/disaster.constants';
import type { ClassifiedEvent, UrgencyResult, VerifiedEvent } from './types';
import { maxLevel } from './utils';

let classifierPromise: Promise<ZeroShotClassificationPipeline> | null = null;

async function getClassifier(): Promise<ZeroShotClassificationPipeline> {
  if (!classifierPromise) {
    classifierPromise = pipeline('zero-shot-classification', NLI_MODEL, {
      device: (process.env.NLI_DEVICE ?? 'cpu') as 'cpu',
    }).catch((error) => {
      classifierPromise = null;
      throw error;
    }) as Promise<ZeroShotClassificationPipeline>;
  }

  return classifierPromise;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

@Injectable()
export class ClassifyUrgencyAgent {
  private readonly logger = new Logger(ClassifyUrgencyAgent.name);

  async classify(event: VerifiedEvent): Promise<ClassifiedEvent> {
    const text = (
      `${event.title}. ${event.summary} ` +
      event.sources
        .slice(0, 3)
        .map((source) => source.snippet.slice(0, 200))
        .join(' ') +
      ` ${event.verification.reasoning ?? ''}`
    ).slice(0, 1500);

    const classifier = await getClassifier();
    const labels = Object.keys(LABEL_TO_LEVEL);
    const output = await classifier(text, labels, {
      hypothesis_template: 'This disaster is {}.',
    });
    const result = Array.isArray(output) ? output[0] : output;

    if (!result || result.labels.length === 0) {
      throw new Error('NLI classifier returned no labels');
    }

    const modelLevel = LABEL_TO_LEVEL[result.labels[0]];

    if (!modelLevel) {
      throw new Error(`Unknown NLI label: ${result.labels[0]}`);
    }

    const score = Number(result.scores[0]);
    const { floor, reasons } = this.deterministicFloor(event);
    const final = maxLevel(modelLevel, floor, LEVEL_RANK) as UrgencyLevelValue;

    const allScores: Record<string, number> = {};

    result.labels.forEach((label, index) => {
      const level = LABEL_TO_LEVEL[label];

      if (level) {
        allScores[level] = round(result.scores[index]);
      }
    });

    const urgency: UrgencyResult = {
      level: final,
      model_level: modelLevel,
      model_score: round(score),
      all_scores: allScores,
      overridden: final !== modelLevel,
      override_reasons: reasons,
    };

    this.logger.debug(
      `[classify] "${event.title}" -> ${final} (model ${modelLevel}, score ${urgency.model_score})`,
    );

    return { ...event, urgency };
  }

  private deterministicFloor(event: VerifiedEvent): {
    floor: UrgencyLevelValue;
    reasons: string[];
  } {
    const text = [
      event.title,
      event.summary,
      ...event.sources.map((source) => source.snippet),
    ].join(' ');

    let floor: UrgencyLevelValue = 'moderate';
    const reasons: string[] = [];

    if (event.type === 'earthquake') {
      const magnitudes = [
        ...text.matchAll(/(?:magnitude|\bM)\s?(\d(?:\.\d)?)/gi),
      ].map((match) => Number(match[1]));

      if (magnitudes.length > 0) {
        const magnitude = Math.max(...magnitudes);

        if (magnitude >= 7.5) {
          floor = maxLevel(floor, 'critical', LEVEL_RANK) as UrgencyLevelValue;
          reasons.push(`M${magnitude} earthquake`);
        } else if (magnitude >= 7.0) {
          floor = maxLevel(floor, 'high', LEVEL_RANK) as UrgencyLevelValue;
          reasons.push(`M${magnitude} earthquake`);
        }
      }
    }

    const deaths = [
      ...text.matchAll(
        /(\d[\d,]*)\s+(?:people\s+)?(?:were\s+)?(?:dead|killed|died|deaths|lives)/gi,
      ),
      ...text.matchAll(
        /(?:killed|death toll (?:rises to|reaches|of))\s+(\d[\d,]*)/gi,
      ),
    ].map((match) => Number(match[1].replace(/,/g, '')));

    if (deaths.length > 0) {
      const count = Math.max(...deaths);

      if (count >= 100) {
        floor = maxLevel(floor, 'critical', LEVEL_RANK) as UrgencyLevelValue;
        reasons.push(`${count} deaths reported`);
      } else if (count >= 10) {
        floor = maxLevel(floor, 'high', LEVEL_RANK) as UrgencyLevelValue;
        reasons.push(`${count} deaths reported`);
      }
    }

    return { floor, reasons };
  }
}
