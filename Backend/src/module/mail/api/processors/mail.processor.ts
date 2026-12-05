import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  MAIL_PROVIDER_TOKEN,
  MAIL_QUEUE,
} from '../../../queue/queue.constants';
import type { MailProvider } from '../providers/mail-provider.interface';
import type { MailJobData } from '../types/mail.types';

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    @Inject(MAIL_PROVIDER_TOKEN) private readonly provider: MailProvider,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<MailJobData>): Promise<void> {
    const data = job.data;

    try {
      const result = await this.provider.send({
        to: data.to,
        subject: data.subject,
        html: data.html,
        text: data.text,
      });

      await this.recordResult(data, {
        status: 'SENT',
        messageId: result.messageId,
        sentAt: new Date(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      await this.recordResult(data, {
        status: 'FAILED',
        lastError: message,
      }).catch(() => undefined);

      this.logger.warn(
        `Mail job ${job.id ?? 'unknown'} (${data.kind}) failed: ${message}`,
      );

      throw error;
    }
  }

  private async recordResult(
    data: MailJobData,
    result: {
      status: 'SENT' | 'FAILED';
      messageId?: string;
      sentAt?: Date;
      lastError?: string;
    },
  ): Promise<void> {
    if (!data.disasterId) {
      return;
    }

    await this.prisma.disasterAlertEmail.updateMany({
      where: {
        disasterId: data.disasterId,
        recipientEmail: data.to,
        kind: data.kind,
      },
      data: {
        status: result.status,
        attempts: { increment: 1 },
        ...(result.messageId === undefined
          ? {}
          : { messageId: result.messageId }),
        ...(result.sentAt === undefined ? {} : { sentAt: result.sentAt }),
        ...(result.lastError === undefined
          ? { lastError: null }
          : { lastError: result.lastError }),
      },
    });
  }
}
