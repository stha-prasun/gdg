import { URGENCY_COLORS } from '../constants/mail.constants';

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) => HTML_ESCAPES[character] ?? character,
  );
}

export function getFrontendBaseUrl(): string {
  const first = (process.env.FRONTEND_URLS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)[0];

  return (first ?? 'http://localhost:5173').replace(/\/+$/, '');
}

export function formatEventDate(eventDate: Date | null): string {
  if (!eventDate) {
    return 'Date unknown';
  }

  return new Date(eventDate).toISOString().slice(0, 10);
}

export function formatUrgencyLabel(level: string): string {
  return level.charAt(0).toUpperCase() + level.slice(1).toLowerCase();
}

export function urgencyColor(level: string): string {
  return URGENCY_COLORS[level.toUpperCase()] ?? URGENCY_COLORS.MODERATE;
}

export function uniqueDomains(
  domains: Array<string | null | undefined>,
): string {
  const seen = new Set<string>();

  for (const domain of domains) {
    if (domain) {
      seen.add(domain);
    }
  }

  return Array.from(seen).join(', ');
}
