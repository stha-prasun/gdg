import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  DISASTER_PIPELINE_JOB,
  DISASTER_PIPELINE_QUEUE,
} from '../../../queue/queue.constants';

const DEFAULT_CRON = '0 */6 * * *';
const SCHEDULER_ID = 'disaster-pipeline-cron';

@Injectable()
export class DisasterPipelineScheduler implements OnModuleInit {
  private readonly logger = new Logger(DisasterPipelineScheduler.name);

  constructor(
    @InjectQueue(DISASTER_PIPELINE_QUEUE)
    private readonly pipelineQueue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.DISASTER_PIPELINE_ENABLED === 'false') {
      this.logger.log('Disaster pipeline cron disabled');
      return;
    }

    const pattern = process.env.DISASTER_CRON?.trim() || DEFAULT_CRON;

    try {
      await this.pipelineQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { pattern },
        {
          name: DISASTER_PIPELINE_JOB,
          data: {},
        },
      );

      this.logger.log(`Disaster pipeline scheduled with "${pattern}"`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(
        `Failed to register disaster pipeline cron: ${message}`,
      );
    }
  }
}
