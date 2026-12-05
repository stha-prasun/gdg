export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSendResult {
  messageId: string;
}

export interface MailProvider {
  readonly name: string;
  isConfigured(): boolean;
  send(message: MailMessage): Promise<MailSendResult>;
}
