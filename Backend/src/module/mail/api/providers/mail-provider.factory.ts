import { Logger } from '@nestjs/common';
import { DEFAULT_MAIL_PROVIDER } from '../constants/mail.constants';
import type { MailProvider } from './mail-provider.interface';
import type { NodemailerProvider } from './nodemailer.provider';
import type { ResendProvider } from './resend.provider';

const logger = new Logger('MailProviderFactory');

export function mailProviderFactory(
  resendProvider: ResendProvider,
  nodemailerProvider: NodemailerProvider,
): MailProvider {
  const selected = (
    process.env.MAIL_PROVIDER?.trim().toLowerCase() || DEFAULT_MAIL_PROVIDER
  ).toLowerCase();

  let provider: MailProvider;

  switch (selected) {
    case 'resend':
      provider = resendProvider;
      break;
    case 'nodemailer':
      provider = nodemailerProvider;
      break;
    default:
      throw new Error(
        `Unsupported MAIL_PROVIDER "${selected}". Expected "resend" or "nodemailer".`,
      );
  }

  if (!provider.isConfigured()) {
    logger.warn(
      `Mail provider "${provider.name}" is selected but not fully configured; mail jobs will fail until credentials are set.`,
    );
  }

  return provider;
}
