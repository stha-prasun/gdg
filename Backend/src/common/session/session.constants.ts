export const SESSION_REPOSITORY = Symbol('SESSION_REPOSITORY');

export const CSRF_HEADER_NAME = 'x-csrf-token';

const DEFAULT_SESSION_COOKIE_NAME = 'gdg_session';
const DEFAULT_SESSION_IDLE_TTL_SECONDS = 60 * 60 * 24 * 7;
const DEFAULT_SESSION_ABSOLUTE_TTL_SECONDS = 60 * 60 * 24 * 30;

function readPositiveNumber(
  value: string | undefined,
  fallback: number,
): number {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getSessionCookieName(): string {
  const configured = process.env.SESSION_COOKIE_NAME?.trim();

  return configured || DEFAULT_SESSION_COOKIE_NAME;
}

export function getSessionIdleTtlSeconds(): number {
  return readPositiveNumber(
    process.env.SESSION_IDLE_TTL_SECONDS,
    DEFAULT_SESSION_IDLE_TTL_SECONDS,
  );
}

export function getSessionAbsoluteTtlSeconds(): number {
  return readPositiveNumber(
    process.env.SESSION_ABSOLUTE_TTL_SECONDS,
    DEFAULT_SESSION_ABSOLUTE_TTL_SECONDS,
  );
}

export function capSessionTtlSeconds(
  idleTtlSeconds: number,
  absoluteExpiresAtMs: number,
  nowMs: number = Date.now(),
): number {
  const remainingAbsoluteSeconds = Math.max(
    0,
    Math.floor((absoluteExpiresAtMs - nowMs) / 1000),
  );

  return Math.min(idleTtlSeconds, remainingAbsoluteSeconds);
}
