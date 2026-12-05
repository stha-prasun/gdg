import type { MailDisaster } from '../types/mail.types';
import {
  escapeHtml,
  formatEventDate,
  formatUrgencyLabel,
  getFrontendBaseUrl,
  uniqueDomains,
  urgencyColor,
} from './format';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function buildAdminAlertEmail(disaster: MailDisaster): RenderedEmail {
  const urgency = formatUrgencyLabel(disaster.urgencyLevel);
  const color = urgencyColor(disaster.urgencyLevel);
  const dashboardUrl = `${getFrontendBaseUrl()}/admin`;
  const confidence = disaster.verification?.confidence;
  const reasoning = disaster.verification?.reasoning ?? '';
  const reasons = disaster.urgency?.override_reasons ?? [];
  const domains = uniqueDomains(
    disaster.sources.map((source) => source.domain),
  );

  const sourcesHtml = disaster.sources
    .map(
      (source) =>
        `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.title)}</a> <span style="color:#64748b">(${escapeHtml(source.domain)})</span></li>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
    <div style="max-width:640px;margin:0 auto;padding:24px">
      <div style="border-left:6px solid ${color};background:#ffffff;border-radius:8px;padding:24px">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${color};font-weight:bold">${escapeHtml(urgency)} urgency - awaiting review</p>
        <h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(disaster.title)}</h1>
        <p style="margin:0 0 8px"><strong>Type:</strong> ${escapeHtml(disaster.type)}</p>
        <p style="margin:0 0 8px"><strong>Location:</strong> ${escapeHtml(disaster.location)}, ${escapeHtml(disaster.country)}</p>
        <p style="margin:0 0 8px"><strong>Event date:</strong> ${escapeHtml(formatEventDate(disaster.eventDate))}</p>
        ${confidence === undefined ? '' : `<p style="margin:0 0 8px"><strong>Verification confidence:</strong> ${escapeHtml(confidence)}</p>`}
        <p style="margin:16px 0;line-height:1.5">${escapeHtml(disaster.summary)}</p>
        ${reasoning ? `<p style="margin:0 0 8px;color:#475569"><strong>Reasoning:</strong> ${escapeHtml(reasoning)}</p>` : ''}
        ${reasons.length > 0 ? `<p style="margin:0 0 8px;color:#475569"><strong>Urgency overrides:</strong> ${escapeHtml(reasons.join(', '))}</p>` : ''}
        <p style="margin:0 0 4px;color:#475569"><strong>Sources:</strong> ${escapeHtml(domains)}</p>
        <ul style="margin:8px 0 20px;padding-left:20px;line-height:1.5">${sourcesHtml}</ul>
        <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold">Review in dashboard</a>
      </div>
    </div>
  </body>
</html>`;

  const text = [
    `[${urgency}] ${disaster.title} - awaiting review`,
    `Type: ${disaster.type}`,
    `Location: ${disaster.location}, ${disaster.country}`,
    `Event date: ${formatEventDate(disaster.eventDate)}`,
    confidence === undefined ? null : `Verification confidence: ${confidence}`,
    '',
    disaster.summary,
    reasoning ? `\nReasoning: ${reasoning}` : null,
    reasons.length > 0 ? `Urgency overrides: ${reasons.join(', ')}` : null,
    '',
    `Review in dashboard: ${dashboardUrl}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  return {
    subject: `[${urgency}] ${disaster.title} - awaiting review`,
    html,
    text,
  };
}
