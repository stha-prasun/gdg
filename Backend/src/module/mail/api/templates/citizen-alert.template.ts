import type { MailDisaster, MailSubscriber } from '../types/mail.types';
import type { RenderedEmail } from './admin-alert.template';
import {
  escapeHtml,
  formatEventDate,
  formatUrgencyLabel,
  getFrontendBaseUrl,
  uniqueDomains,
  urgencyColor,
} from './format';

export function buildCitizenAlertEmail(
  disaster: MailDisaster,
  subscriber: MailSubscriber,
): RenderedEmail {
  const urgency = formatUrgencyLabel(disaster.urgencyLevel);
  const color = urgencyColor(disaster.urgencyLevel);
  const domains = uniqueDomains(
    disaster.sources.map((source) => source.domain),
  );
  const unsubscribeUrl = `${getFrontendBaseUrl()}/subscribe/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribeToken)}`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
    <div style="max-width:600px;margin:0 auto;padding:24px">
      <div style="background:#ffffff;border-radius:8px;overflow:hidden">
        <div style="height:6px;background:${color}"></div>
        <div style="padding:24px">
          <h1 style="margin:0 0 12px;font-size:22px">${escapeHtml(disaster.title)}</h1>
          <p style="margin:0 0 16px;color:${color};font-weight:bold">${escapeHtml(urgency)} urgency. ${escapeHtml(disaster.location)}, ${escapeHtml(disaster.country)}. ${escapeHtml(formatEventDate(disaster.eventDate))}.</p>
          <p style="margin:0 0 16px;line-height:1.6">${escapeHtml(disaster.summary)}</p>
          <p style="margin:0 0 24px;color:#475569">Reported by ${escapeHtml(domains)}.</p>
          <p style="margin:0;font-size:12px;color:#64748b">You are receiving this because you subscribed to disaster alerts. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748b">Unsubscribe</a>.</p>
        </div>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    `[${urgency}] ${disaster.title}`,
    '',
    `${urgency} urgency. ${disaster.location}, ${disaster.country}. ${formatEventDate(disaster.eventDate)}.`,
    '',
    disaster.summary,
    '',
    `Reported by ${domains}.`,
    '',
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');

  return {
    subject: `[${urgency}] ${disaster.title}`,
    html,
    text,
  };
}
