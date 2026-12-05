import { Module } from '@nestjs/common';
import { MailModule } from '../../mail/api/mail.module';
import { SUBSCRIBER_REPOSITORY } from './constants/subscriber.constants';
import { PrismaSubscriberRepository } from './repository/prisma-subscriber.repository';
import { SubscriberController } from './subscriber.controller';
import { SubscriberService } from './subscriber.service';

@Module({
  imports: [MailModule],
  controllers: [SubscriberController],
  providers: [
    SubscriberService,
    {
      provide: SUBSCRIBER_REPOSITORY,
      useClass: PrismaSubscriberRepository,
    },
  ],
  exports: [SUBSCRIBER_REPOSITORY],
})
export class SubscriberModule {}
