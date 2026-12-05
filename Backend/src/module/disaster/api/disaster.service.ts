import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MailService } from '../../mail/api/mail.service';
import type { MailDisaster } from '../../mail/api/types/mail.types';
import { RagService } from '../../rag/api/rag.service';
import type { SafetyAdvice } from '../../rag/api/types/rag.types';
import { SUBSCRIBER_REPOSITORY } from '../../subscriber/api/constants/subscriber.constants';
import type { SubscriberRepository } from '../../subscriber/api/interface/subscriber-repository.interface';
import type { Country } from './constants/disaster.constants';
import { DISASTER_REPOSITORY } from './constants/disaster.constants';
import { DisasterEventsService } from './disaster-events.service';
import type { DecisionDto } from './dto/decision.dto';
import type {
  AdminListDisastersQueryDto,
  CountryFilter,
  ListDisastersQueryDto,
} from './dto/list-disasters-query.dto';
import type { DisasterEntity } from './entities/disaster.entity';
import type { DisasterRepository } from './interface/disaster-repository.interface';
import { DisasterPipelineService } from './pipeline/disaster-pipeline.service';

const DEFAULT_PUBLIC_LIMIT = 50;
const ADMIN_LIST_LIMIT = 100;

@Injectable()
export class DisasterService {
  private readonly logger = new Logger(DisasterService.name);

  constructor(
    @Inject(DISASTER_REPOSITORY)
    private readonly disasters: DisasterRepository,
    @Inject(SUBSCRIBER_REPOSITORY)
    private readonly subscribers: SubscriberRepository,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(DisasterPipelineService)
    private readonly pipeline: DisasterPipelineService,
    @Inject(RagService) private readonly rag: RagService,
    @Inject(DisasterEventsService)
    private readonly events: DisasterEventsService,
  ) {}

  async listPublic(query: ListDisastersQueryDto) {
    const rows = await this.disasters.findApproved(
      this.resolveCountry(query.country),
      query.limit ?? DEFAULT_PUBLIC_LIMIT,
    );

    return rows.map((row) => row.toPublic());
  }

  async listAdmin(query: AdminListDisastersQueryDto) {
    const rows = await this.disasters.findMany({
      status: query.status,
      country: this.resolveCountry(query.country),
      limit: ADMIN_LIST_LIMIT,
    });

    return rows.map((row) => row.toAdmin());
  }

  async getAdmin(id: string) {
    const disaster = await this.requireDisaster(id);

    return disaster.toAdmin();
  }

  async listDispatches(id: string) {
    await this.requireDisaster(id);

    return this.disasters.findDispatches(id);
  }

  async runPipeline(): Promise<{ jobId: string | null }> {
    const jobId = await this.pipeline.enqueue();

    return { jobId: jobId ?? null };
  }

  async decide(id: string, dto: DecisionDto, userId: string) {
    const disaster = await this.requireDisaster(id);

    const now = new Date();
    let transitioned: boolean;

    switch (dto.decision) {
      case 'APPROVE':
        transitioned = await this.disasters.transition(
          id,
          ['PENDING_REVIEW', 'HELD'],
          'APPROVED',
          now,
          userId,
        );
        break;
      case 'HOLD':
        transitioned = await this.disasters.transition(
          id,
          ['PENDING_REVIEW'],
          'HELD',
          now,
          userId,
        );
        break;
      case 'RESTORE':
        transitioned = await this.disasters.transition(
          id,
          ['HELD'],
          'PENDING_REVIEW',
          null,
          null,
        );
        break;
    }

    if (!transitioned) {
      throw new ConflictException(
        'This disaster is not in a state that allows that decision',
      );
    }

    const updated = (await this.requireDisaster(id)).toAdmin();
    this.events.disasterUpdated(updated);

    if (dto.decision === 'APPROVE') {
      const safetyAdvice = await this.buildSafetyAdvice(disaster);

      await this.fanOutCitizenAlerts(id, safetyAdvice);
    }

    return updated;
  }

  private resolveCountry(filter?: CountryFilter): Country | undefined {
    if (!filter || filter === 'all') {
      return undefined;
    }

    return filter;
  }

  private async requireDisaster(id: string): Promise<DisasterEntity> {
    const disaster = await this.disasters.findById(id);

    if (!disaster) {
      throw new NotFoundException('Disaster not found');
    }

    return disaster;
  }

  private async buildSafetyAdvice(
    disaster: DisasterEntity,
  ): Promise<SafetyAdvice | null> {
    try {
      return await this.rag.getSafetyAdvice({
        type: disaster.type,
        title: disaster.title,
        summary: disaster.summary,
        location: disaster.location,
        country: disaster.country,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.warn(
        `Failed to generate safety advice for ${disaster.id}: ${message}`,
      );

      return null;
    }
  }

  private async fanOutCitizenAlerts(
    id: string,
    safetyAdvice: SafetyAdvice | null,
  ): Promise<void> {
    const disaster = await this.disasters.findById(id);

    if (!disaster) {
      return;
    }

    const subscribers = await this.subscribers.findConfirmedActive();
    const mailDisaster = this.toMailDisaster(disaster, safetyAdvice);
    let queued = 0;

    for (const subscriber of subscribers) {
      try {
        await this.mail.sendCitizenAlert(mailDisaster, subscriber);
        queued += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        this.logger.warn(
          `Failed to enqueue citizen alert for ${subscriber.id}: ${message}`,
        );
      }
    }

    this.logger.log(
      `Approved disaster ${id}; queued ${queued}/${subscribers.length} citizen alerts`,
    );
  }

  private toMailDisaster(
    disaster: DisasterEntity,
    safetyAdvice: SafetyAdvice | null,
  ): MailDisaster {
    return {
      id: disaster.id,
      title: disaster.title,
      type: disaster.type,
      country: disaster.country,
      location: disaster.location,
      eventDate: disaster.eventDate,
      summary: disaster.summary,
      safetyAdvice: safetyAdvice
        ? {
            actions: safetyAdvice.actions,
            pages: safetyAdvice.pages,
            source: safetyAdvice.source,
          }
        : null,
      urgencyLevel: disaster.urgency.level,
      urgency: disaster.urgency,
      verification: disaster.verification,
      sources: disaster.sources,
    };
  }
}
