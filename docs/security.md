# Authentication and Security

## Admin authentication

- Session-based auth, not JWT.
- Session data is stored in Redis.
- Cookie name: `SESSION_COOKIE_NAME`, default `gdg_session`.
- Cookie is `httpOnly`; `sameSite` and `secure` are configurable.
- Idle TTL: 7 days by default (`SESSION_IDLE_TTL_SECONDS`).
- Absolute TTL: 30 days by default (`SESSION_ABSOLUTE_TTL_SECONDS`).
- A CSRF token is returned on login and `/auth/me`.
- State-changing admin requests require the `x-csrf-token` header.
- Admin role is required for admin disaster routes.

Passwords are hashed with bcrypt; `BCRYPT_ROUNDS` defaults to `12`.

### Password policy

Seed admin passwords must be:

- At least 12 characters.
- At most 72 UTF-8 bytes.

## Rate limits

Redis-backed throttling:

| Scope | Default |
| ----- | ------- |
| Login | 10 requests per 60 seconds |
| Subscribe | 5 requests per 60 seconds |

Configured with `LOGIN_RATE_LIMIT`, `LOGIN_RATE_TTL_SECONDS`, `SUBSCRIBE_RATE_LIMIT`, and `SUBSCRIBE_RATE_TTL_SECONDS`.

When the limit is exceeded the API returns `429`. The Android client maps this to a friendly "too many attempts" message.

## Subscriber privacy

- Email is normalized and validated.
- The subscribe response is neutral and identical whether or not the address exists, which prevents email enumeration.
- Double opt-in confirmation token.
- Permanent unsubscribe token.
- Unsubscribe works for pending and active subscribers.
- Confirmation tokens are cleared after confirmation; unsubscribe tokens are generated once and reused.

## CORS

Allowed origins come from `FRONTEND_URLS` as a comma-separated list. Credentials are enabled. Allowed headers include `x-csrf-token` and `Last-Event-ID`.

Because credentials are enabled, do not use a wildcard origin in production. List the real frontend and admin origins.

## CSRF

- Login returns a CSRF token.
- `/auth/me` also returns the current token.
- All non-GET admin actions require the header:

```http
x-csrf-token: <token from login or /auth/me>
```

- `EventSource` cannot set custom headers; SSE is protected by the session cookie and is read-only.

## SSE access

- Endpoint: `GET /api/v1/disasters/admin/stream`
- Requires an `ADMIN` session cookie.
- Read-only stream; no state changes occur over SSE.

## Transport and deployment hardening

Production recommendations:

- Set `SESSION_COOKIE_SECURE=true` behind HTTPS.
- Set `SESSION_COOKIE_SAME_SITE` to `lax` or `strict` as appropriate.
- Use a strong `SEED_ADMIN_PASSWORD`.
- Disable or protect Swagger with `SWAGGER_ENABLED=false`.
- Set `FRONTEND_URLS` to the real origins, not localhost.
- Do not expose PostgreSQL or Redis publicly. The Compose ports are for local development.
- Keep the reverse proxy from buffering SSE and give the stream a long read timeout.
- Rotate mail and AI provider keys; never commit them.

The Android manifest currently allows cleartext traffic for local development. Use a public HTTPS host for release builds.

## Threat model notes

- There is no public registration, password reset, or admin user management.
- There is no multi-factor authentication.
- There is no per-user audit log beyond the disaster decision fields and mail dispatch log.
- SSE state is in-memory and single-instance; scaling out requires a shared event bus.
