import { Injectable } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { DEFAULT_MAIL_FROM_NAME } from '../constants/mail.constants';
import type {
  MailMessage,
  MailProvider,
  MailSendResult,
} from './mail-provider.interface';

@Injectable()
export class NodemailerProvider implements MailProvider {
  readonly name = 'nodemailer';

  private readonly host: string;
  private readonly port: number;
  private readonly user: string;
  private readonly pass: string;
  private readonly secure: boolean;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private transporter: Transporter | null = null;

  constructor() {
    this.host = process.env.SMTP_HOST?.trim() ?? '';
    this.port = Number(process.env.SMTP_PORT ?? 587);
    this.user = process.env.SMTP_USER?.trim() ?? '';
    this.pass = process.env.SMTP_PASS ?? '';
    this.secure = process.env.SMTP_SECURE === 'true';
    this.fromEmail = process.env.MAIL_FROM_EMAIL?.trim() ?? '';
    this.fromName =
      process.env.MAIL_FROM_NAME?.trim() || DEFAULT_MAIL_FROM_NAME;
  }

  isConfigured(): boolean {
    return (
      this.host.length > 0 &&
      Number.isFinite(this.port) &&
      this.user.length > 0 &&
      this.pass.length > 0 &&
      this.fromEmail.length > 0
    );
  }

  async send(message: MailMessage): Promise<MailSendResult> {
    if (!this.isConfigured()) {
      throw new Error(
        'Nodemailer mail provider is not configured (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM_EMAIL)',
      );
    }

    const transporter = this.transporter ?? this.createTransporter();
    this.transporter = transporter;

    const info = await transporter.sendMail({
      from: `${this.fromName} <${this.fromEmail}>`,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    return { messageId: info.messageId ?? '' };
  }

  private createTransporter(): Transporter {
    return nodemailer.createTransport({
      host: this.host,
      port: this.port,
      secure: this.secure,
      auth: {
        user: this.user,
        pass: this.pass,
      },
    });
  }
}
