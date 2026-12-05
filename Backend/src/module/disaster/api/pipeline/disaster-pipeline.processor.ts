import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { DISASTER_PIPELINE_QUEUE } from '../../../queue/queue.constants';
import { DisasterPipelineService } from './disaster-pipeline.service';

@Processor(DISASTER_PIPELINE_QUEUE)
export class DisasterPipelineProcessor extends WorkerHost {
  private readonly logger = new Logger(DisasterPipelineProcessor.name);

  constructor(
    @Inject(DisasterPipelineService)
    private readonly pipeline: DisasterPipelineService,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    this.logger.log(`Running pipeline job ${job.id ?? 'unknown'}`);

    return this.pipeline.run();
  }
}
