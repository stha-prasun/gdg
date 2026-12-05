import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { normalizeEmail } from '../../../common';
import { MailService } from '../../mail/api/mail.service';
import { SUBSCRIBER_REPOSITORY } from './constants/subscriber.constants';
import type { SubscribeDto } from './dto/subscribe.dto';
import { SubscriberEntity } from './entities/subscriber.entity';
import type { SubscriberRepository } from './interface/subscriber-repository.interface';

function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class SubscriberService {
  private readonly logger = new Logger(SubscriberService.name);

  constructor(
    @Inject(SUBSCRIBER_REPOSITORY)
    private readonly subscribers: SubscriberRepository,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  async subscribe(dto: SubscribeDto): Promise<void> {
    const email = normalizeEmail(dto.email);
    const existing = await this.subscribers.findByEmail(email);

    if (existing?.isActive) {
      return;
    }

    if (existing) {
      const updated = new SubscriberEntity(
        existing.id,
        existing.email,
        false,
        generateToken(),
        existing.confirmedAt,
        existing.unsubscribeToken,
        existing.createdAt,
        new Date(),
      );

      await this.subscribers.update(updated);
      await this.enqueueConfirm(updated);

      return;
    }

    const now = new Date();
    const subscriber = new SubscriberEntity(
      randomUUID(),
      email,
      false,
      generateToken(),
      null,
      generateToken(),
      now,
      now,
    );

    await this.subscribers.create(subscriber);
    await this.enqueueConfirm(subscriber);
  }

  async confirm(token: string): Promise<{ message: string }> {
    const subscriber = await this.subscribers.confirmByToken(token);

    if (!subscriber) {
      return {
        message: 'This confirmation link is invalid or has already been used.',
      };
    }

    return { message: 'Your subscription is confirmed.' };
  }

  async unsubscribe(token: string): Promise<{ message: string }> {
    const subscriber = await this.subscribers.unsubscribeByToken(token);

    if (!subscriber) {
      return { message: 'This unsubscribe link is invalid.' };
    }

    return { message: 'You have been unsubscribed.' };
  }

  private async enqueueConfirm(subscriber: SubscriberEntity): Promise<void> {
    try {
      await this.mail.sendSubscribeConfirm(subscriber);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(
        `Failed to enqueue confirmation email for subscriber ${subscriber.id}: ${message}`,
      );
    }
  }
}
