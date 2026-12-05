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

function formatSafetyPages(pages: number[]): string {
  const unique = [...new Set(pages)].sort((left, right) => left - right);

  if (unique.length === 0) {
    return '';
  }

  if (unique.length === 1) {
    return `, p. ${unique[0]}`;
  }

  return `, pp. ${unique[0]}-${unique[unique.length - 1]}`;
}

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
  const safety = disaster.safetyAdvice;
  const safetyActions =
    safety?.actions.filter((action) => action.trim().length > 0) ?? [];
  const safetyPages = safety?.pages ?? [];
  const safetySource = safety?.source ?? '';
  const safetyHtml =
    safetyActions.length > 0
      ? `<div style="margin:0 0 24px;padding:16px;background:#fef2f2;border-left:4px solid #dc2626;border-radius:4px">
            <h2 style="margin:0 0 8px;font-size:16px;color:#991b1b">What to do now</h2>
            <ul style="margin:0 0 12px;padding-left:20px;line-height:1.6">
              ${safetyActions
                .map(
                  (action) =>
                    `<li style="margin:0 0 6px">${escapeHtml(action)}</li>`,
                )
                .join('')}
            </ul>
            <p style="margin:0 0 4px;font-size:12px;color:#475569">Source: ${escapeHtml(safetySource)}${escapeHtml(formatSafetyPages(safetyPages))}.</p>
            <p style="margin:0;font-size:12px;color:#475569">This is general guidance. Follow instructions from local authorities.</p>
          </div>`
      : '';
  const safetyText =
    safetyActions.length > 0
      ? [
          'What to do now',
          ...safetyActions.map((action, index) => `${index + 1}. ${action}`),
          `Source: ${safetySource}${formatSafetyPages(safetyPages)}.`,
          'This is general guidance. Follow instructions from local authorities.',
          '',
        ]
      : [];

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
          ${safetyHtml}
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
    ...safetyText,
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
