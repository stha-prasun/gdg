import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { BloomFilterService, normalizeEmail } from '../../../common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  MAIL_JOB,
  MAIL_PROVIDER_TOKEN,
  MAIL_QUEUE,
} from '../../queue/queue.constants';
import type { MailProvider } from './providers/mail-provider.interface';
import { buildAdminAlertEmail } from './templates/admin-alert.template';
import { buildCitizenAlertEmail } from './templates/citizen-alert.template';
import { buildSubscribeConfirmEmail } from './templates/subscribe-confirm.template';
import type {
  MailDisaster,
  MailJobData,
  MailKindValue,
  MailSubscriber,
} from './types/mail.types';

function mailJobOptions() {
  return {
    attempts: Number(process.env.QUEUE_MAIL_ATTEMPTS ?? 5),
    backoff: {
      type: 'exponential' as const,
      delay: Number(process.env.QUEUE_MAIL_BACKOFF_MS ?? 5000),
    },
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 604800 },
  };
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
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(MAIL_PROVIDER_TOKEN) private readonly provider: MailProvider,
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(BloomFilterService)
    private readonly bloom: BloomFilterService,
  ) {}

  async sendAdminAlert(disaster: MailDisaster): Promise<void> {
    const recipient =
      process.env.SEED_ADMIN_EMAIL?.trim() ||
      process.env.RESEND_TO_EMAIL?.trim();

    if (!recipient) {
      this.logger.warn(
        `SEED_ADMIN_EMAIL or RESEND_TO_EMAIL is not set; skipping admin alert for disaster ${disaster.id}`,
      );
      return;
    }

    const rendered = buildAdminAlertEmail(disaster);
    const shouldSend = await this.prepareLog(
      disaster.id,
      null,
      recipient,
      'ADMIN_ALERT',
    );

    if (!shouldSend) {
      return;
    }

    await this.enqueue(`admin:${disaster.id}`, {
      kind: 'ADMIN_ALERT',
      to: recipient,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      disasterId: disaster.id,
    });
  }

  async sendCitizenAlert(
    disaster: MailDisaster,
    subscriber: MailSubscriber,
  ): Promise<void> {
    const rendered = buildCitizenAlertEmail(disaster, subscriber);
    const shouldSend = await this.prepareLog(
      disaster.id,
      subscriber.id,
      subscriber.email,
      'CITIZEN_ALERT',
      `mail:citizen-alert:${disaster.id}`,
    );

    if (!shouldSend) {
      return;
    }

    await this.enqueue(`citizen:${disaster.id}:${subscriber.id}`, {
      kind: 'CITIZEN_ALERT',
      to: subscriber.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      disasterId: disaster.id,
      subscriberId: subscriber.id,
    });
  }

  async sendSubscribeConfirm(subscriber: MailSubscriber): Promise<void> {
    const rendered = buildSubscribeConfirmEmail(subscriber);
    const tokenPrefix = (subscriber.confirmToken ?? '').slice(0, 8);

    await this.enqueue(`confirm:${subscriber.id}:${tokenPrefix}`, {
      kind: 'SUBSCRIBE_CONFIRM',
      to: subscriber.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      subscriberId: subscriber.id,
    });
  }

  private async prepareLog(
    disasterId: string,
    subscriberId: string | null,
    recipientEmail: string,
    kind: MailKindValue,
    bloomNamespace: string | null = null,
  ): Promise<boolean> {
    const bloomValue = normalizeEmail(recipientEmail);
    const maybeSeen =
      bloomNamespace === null
        ? true
        : await this.bloom.mightContain(bloomNamespace, bloomValue);

    if (bloomNamespace !== null && !maybeSeen) {
      await this.bloom.add(bloomNamespace, bloomValue);

      try {
        await this.createLog(disasterId, subscriberId, recipientEmail, kind);

        return true;
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }

    const existing = await this.prisma.disasterAlertEmail.findUnique({
      where: {
        disasterId_recipientEmail_kind: {
          disasterId,
          recipientEmail,
          kind,
        },
      },
    });

    if (existing?.status === 'SENT') {
      return false;
    }

    if (existing) {
      await this.prisma.disasterAlertEmail.update({
        where: { id: existing.id },
        data: {
          status: 'QUEUED',
          lastError: null,
          provider: this.provider.name,
        },
      });

      return true;
    }

    await this.createLog(disasterId, subscriberId, recipientEmail, kind);

    return true;
  }

  private async createLog(
    disasterId: string,
    subscriberId: string | null,
    recipientEmail: string,
    kind: MailKindValue,
  ): Promise<void> {
    await this.prisma.disasterAlertEmail.create({
      data: {
        disasterId,
        subscriberId,
        recipientEmail,
        kind,
        provider: this.provider.name,
        status: 'QUEUED',
      },
    });
  }

  private async enqueue(jobId: string, data: MailJobData): Promise<void> {
    await this.mailQueue.add(MAIL_JOB, data, {
      ...mailJobOptions(),
      jobId,
    });
  }
}
