import { createHash } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { MailService } from '../../../mail/api/mail.service';
import type { MailDisaster } from '../../../mail/api/types/mail.types';
import type { Prisma } from '../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  DISASTER_PIPELINE_JOB,
  DISASTER_PIPELINE_QUEUE,
} from '../../../queue/queue.constants';
import { ClassifyUrgencyAgent } from '../agents/classify-urgency.agent';
import { SearchDisasterAgent } from '../agents/search-disaster.agent';
import type { ClassifiedEvent } from '../agents/types';
import { parseDate } from '../agents/utils';
import { VerifyDisasterAgent } from '../agents/verify-disaster.agent';
import {
  type Country,
  DISASTER_REPOSITORY,
  getActiveCountries,
  LEVEL_RANK,
  type UrgencyLevelValue,
} from '../constants/disaster.constants';
import { DisasterEventsService } from '../disaster-events.service';
import type { DisasterRepository } from '../interface/disaster-repository.interface';

export interface PipelineSummary {
  scanned: number;
  verified: number;
  inserted: number;
  skipped: number;
}

const COUNTRY_TO_DB: Record<Country, 'NEPAL' | 'INDIA' | 'CHINA'> = {
  Nepal: 'NEPAL',
  India: 'INDIA',
  China: 'CHINA',
};

const URGENCY_TO_DB: Record<
  UrgencyLevelValue,
  'MODERATE' | 'HIGH' | 'CRITICAL'
> = {
  moderate: 'MODERATE',
  high: 'HIGH',
  critical: 'CRITICAL',
};

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function fingerprintOf(event: ClassifiedEvent): string {
  const eventDate =
    parseDate(event.event_date)?.toISOString().slice(0, 10) ?? 'unknown';
  const raw = [
    event.country,
    event.type,
    event.location.toLowerCase(),
    eventDate,
    normalizeTitle(event.title),
  ].join('|');

  return createHash('sha256').update(raw).digest('hex');
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

@Injectable()
export class DisasterPipelineService {
  private readonly logger = new Logger(DisasterPipelineService.name);

  constructor(
    @Inject(SearchDisasterAgent)
    private readonly searchAgent: SearchDisasterAgent,
    @Inject(VerifyDisasterAgent)
    private readonly verifyAgent: VerifyDisasterAgent,
    @Inject(ClassifyUrgencyAgent)
    private readonly classifyAgent: ClassifyUrgencyAgent,
    @Inject(MailService) private readonly mailService: MailService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(DISASTER_REPOSITORY)
    private readonly disasters: DisasterRepository,
    @Inject(DisasterEventsService)
    private readonly events: DisasterEventsService,
    @InjectQueue(DISASTER_PIPELINE_QUEUE)
    private readonly pipelineQueue: Queue,
  ) {}

  async enqueue(): Promise<string | undefined> {
    const job = await this.pipelineQueue.add(DISASTER_PIPELINE_JOB, {});

    return job.id;
  }

  async run(): Promise<PipelineSummary> {
    try {
      return await this.runInternal();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.events.pipelineFailed(message);
      throw error;
    }
  }

  private async runInternal(): Promise<PipelineSummary> {
    const candidates = await this.searchAgent.search(getActiveCountries());

    this.logger.log(`Search returned ${candidates.length} candidate events`);

    const classified: ClassifiedEvent[] = [];

    for (const candidate of candidates) {
      const verified = await this.verifyAgent.verify(candidate);

      if (!verified.verification.verified) {
        this.logger.debug(`Dropped "${candidate.title}"`);
        continue;
      }

      try {
        classified.push(await this.classifyAgent.classify(verified));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        this.logger.warn(
          `Urgency classification failed for "${candidate.title}": ${message}`,
        );
      }
    }

    classified.sort(
      (a, b) => LEVEL_RANK[b.urgency.level] - LEVEL_RANK[a.urgency.level],
    );

    let inserted = 0;
    let skipped = 0;

    for (const event of classified) {
      const id = await this.persist(event);

      if (!id) {
        skipped += 1;
        continue;
      }

      inserted += 1;

      const disaster = await this.disasters.findById(id);

      if (disaster) {
        this.events.disasterCreated(disaster.toAdmin());
      }

      try {
        await this.mailService.sendAdminAlert(this.toMailDisaster(id, event));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        this.logger.warn(
          `Failed to enqueue admin alert for disaster ${id}: ${message}`,
        );
      }
    }

    const summary: PipelineSummary = {
      scanned: candidates.length,
      verified: classified.length,
      inserted,
      skipped,
    };

    this.logger.log(
      `Pipeline finished: scanned=${summary.scanned} verified=${summary.verified} inserted=${summary.inserted} skipped=${summary.skipped}`,
    );

    this.events.pipelineCompleted(summary);

    return summary;
  }

  private async persist(event: ClassifiedEvent): Promise<string | null> {
    const fingerprint = fingerprintOf(event);

    try {
      const created = await this.prisma.disaster.create({
        data: {
          title: event.title,
          type: event.type,
          country: COUNTRY_TO_DB[event.country],
          location: event.location,
          eventDate: parseDate(event.event_date),
          summary: event.summary,
          sources: event.sources as unknown as Prisma.InputJsonValue,
          verification: event.verification as unknown as Prisma.InputJsonValue,
          urgency: event.urgency as unknown as Prisma.InputJsonValue,
          urgencyLevel: URGENCY_TO_DB[event.urgency.level],
          status: 'PENDING_REVIEW',
          fingerprint,
        },
        select: { id: true },
      });

      return created.id;
    } catch (error) {
      if (isUniqueViolation(error)) {
        this.logger.debug(`Duplicate disaster skipped: ${event.title}`);
        return null;
      }

      throw error;
    }
  }

  private toMailDisaster(id: string, event: ClassifiedEvent): MailDisaster {
    return {
      id,
      title: event.title,
      type: event.type,
      country: event.country,
      location: event.location,
      eventDate: parseDate(event.event_date),
      summary: event.summary,
      urgencyLevel: event.urgency.level,
      urgency: event.urgency,
      verification: event.verification,
      sources: event.sources,
    };
  }
}
