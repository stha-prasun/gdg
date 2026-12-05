import type { MailSubscriber } from '../types/mail.types';
import type { RenderedEmail } from './admin-alert.template';
import { escapeHtml, getFrontendBaseUrl } from './format';

export function buildSubscribeConfirmEmail(
  subscriber: MailSubscriber,
): RenderedEmail {
  const base = getFrontendBaseUrl();
  const token = subscriber.confirmToken ?? '';
  const confirmUrl = `${base}/subscribe/confirm?token=${encodeURIComponent(token)}`;
  const unsubscribeUrl = `${base}/subscribe/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribeToken)}`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
    <div style="max-width:600px;margin:0 auto;padding:24px">
      <div style="background:#ffffff;border-radius:8px;padding:24px">
        <h1 style="margin:0 0 12px;font-size:22px">Confirm your disaster alerts subscription</h1>
        <p style="margin:0 0 20px;line-height:1.6">Confirm this email address to receive disaster alerts for Nepal, India and China.</p>
        <a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold">Confirm subscription</a>
        <p style="margin:24px 0 0;font-size:12px;color:#64748b">If you did not request this, you can ignore this email or <a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748b">unsubscribe</a>.</p>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    'Confirm your disaster alerts subscription',
    '',
    'Open the link below to confirm this email address:',
    confirmUrl,
    '',
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');

  return {
    subject: 'Confirm your disaster alerts subscription',
    html,
    text,
  };
}
