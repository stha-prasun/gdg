import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/api/auth.module';
import { MailModule } from '../../mail/api/mail.module';
import { DISASTER_PIPELINE_QUEUE } from '../../queue/queue.constants';
import { RagModule } from '../../rag/api/rag.module';
import { SubscriberModule } from '../../subscriber/api/subscriber.module';
import { AdminDisasterController } from './admin-disaster.controller';
import { ClassifyUrgencyAgent } from './agents/classify-urgency.agent';
import { SearchDisasterAgent } from './agents/search-disaster.agent';
import { VerifyDisasterAgent } from './agents/verify-disaster.agent';
import { DISASTER_REPOSITORY } from './constants/disaster.constants';
import { DisasterController } from './disaster.controller';
import { DisasterService } from './disaster.service';
import { DisasterEventsService } from './disaster-events.service';
import { DisasterPipelineProcessor } from './pipeline/disaster-pipeline.processor';
import { DisasterPipelineScheduler } from './pipeline/disaster-pipeline.scheduler';
import { DisasterPipelineService } from './pipeline/disaster-pipeline.service';
import { PrismaDisasterRepository } from './repository/prisma-disaster.repository';

@Module({
  imports: [
    BullModule.registerQueue({ name: DISASTER_PIPELINE_QUEUE }),
    MailModule,
    SubscriberModule,
    AuthModule,
    RagModule,
  ],
  controllers: [DisasterController, AdminDisasterController],
  providers: [
    SearchDisasterAgent,
    VerifyDisasterAgent,
    ClassifyUrgencyAgent,
    DisasterPipelineService,
    DisasterPipelineProcessor,
    DisasterPipelineScheduler,
    DisasterEventsService,
    DisasterService,
    {
      provide: DISASTER_REPOSITORY,
      useClass: PrismaDisasterRepository,
    },
  ],
  exports: [DisasterPipelineService],
})
export class DisasterModule {}
