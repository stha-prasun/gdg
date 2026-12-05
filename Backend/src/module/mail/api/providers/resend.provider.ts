import { Injectable } from '@nestjs/common';
import { Resend } from 'resend';
import { DEFAULT_MAIL_FROM_NAME } from '../constants/mail.constants';
import type {
  MailMessage,
  MailProvider,
  MailSendResult,
} from './mail-provider.interface';

@Injectable()
export class ResendProvider implements MailProvider {
  readonly name = 'resend';

  private readonly apiKey: string;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private client: Resend | null = null;

  constructor() {
    this.apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
    this.fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      process.env.MAIL_FROM_EMAIL?.trim() ||
      '';
    this.fromName =
      process.env.MAIL_FROM_NAME?.trim() || DEFAULT_MAIL_FROM_NAME;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0 && this.fromEmail.length > 0;
  }

  async send(message: MailMessage): Promise<MailSendResult> {
    if (!this.isConfigured()) {
      throw new Error(
        'Resend mail provider is not configured (RESEND_API_KEY, RESEND_FROM_EMAIL or MAIL_FROM_EMAIL)',
      );
    }

    const client = this.client ?? new Resend(this.apiKey);
    this.client = client;

    const result = await client.emails.send({
      from: `${this.fromName} <${this.fromEmail}>`,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    if (result.error) {
      throw new Error(result.error.message);
    }

    return { messageId: result.data?.id ?? '' };
  }
}
