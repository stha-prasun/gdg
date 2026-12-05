export function trimString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : (value as string);
}

export function normalizeEmail(value: unknown): string {
  return trimString(value).toLowerCase();
}
