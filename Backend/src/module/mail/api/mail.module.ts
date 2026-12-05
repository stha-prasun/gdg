import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MAIL_PROVIDER_TOKEN, MAIL_QUEUE } from '../../queue/queue.constants';
import { MailService } from './mail.service';
import { MailProcessor } from './processors/mail.processor';
import { mailProviderFactory } from './providers/mail-provider.factory';
import { NodemailerProvider } from './providers/nodemailer.provider';
import { ResendProvider } from './providers/resend.provider';

@Module({
  imports: [BullModule.registerQueue({ name: MAIL_QUEUE })],
  providers: [
    MailService,
    MailProcessor,
    ResendProvider,
    NodemailerProvider,
    {
      provide: MAIL_PROVIDER_TOKEN,
      useFactory: mailProviderFactory,
      inject: [ResendProvider, NodemailerProvider],
    },
  ],
  exports: [MailService],
})
export class MailModule {}
