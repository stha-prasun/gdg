import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MailModule } from '../../mail/api/mail.module';
import { DISASTER_PIPELINE_QUEUE } from '../../queue/queue.constants';
import { ClassifyUrgencyAgent } from './agents/classify-urgency.agent';
import { SearchDisasterAgent } from './agents/search-disaster.agent';
import { VerifyDisasterAgent } from './agents/verify-disaster.agent';
import { DisasterPipelineProcessor } from './pipeline/disaster-pipeline.processor';
import { DisasterPipelineScheduler } from './pipeline/disaster-pipeline.scheduler';
import { DisasterPipelineService } from './pipeline/disaster-pipeline.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: DISASTER_PIPELINE_QUEUE }),
    MailModule,
  ],
  providers: [
    SearchDisasterAgent,
    VerifyDisasterAgent,
    ClassifyUrgencyAgent,
    DisasterPipelineService,
    DisasterPipelineProcessor,
    DisasterPipelineScheduler,
  ],
  exports: [DisasterPipelineService],
})
export class DisasterModule {}
