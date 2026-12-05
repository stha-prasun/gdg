# API Reference

Base URL: `http://localhost:3000/api/v1`

Swagger UI: `http://localhost:3000/api/docs`

All routes use URI versioning with version `1`. Request and response bodies are JSON unless noted.

## Authentication model

- Admin auth is session-based (Redis-backed), not JWT.
- The session cookie is `httpOnly`.
- State-changing admin requests also require the `x-csrf-token` header.
- Public routes need no cookies.

## Auth

| Method | Path | Auth | CSRF | Description |
| ------ | ---- | ---- | ---- | ----------- |
| `POST` | `/auth/login` | Public | No | Authenticate and create a session |
| `POST` | `/auth/logout` | Session | Yes | Destroy the current session |
| `GET` | `/auth/me` | Session | No | Return the current user and CSRF token |

Login response:

```json
{
  "user": {
    "id": "uuid",
    "email": "admin@example.com",
    "role": "ADMIN",
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z"
  },
  "csrfToken": "token"
}
```

Login example:

```bash
curl -c cookies.txt \
  -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}'
```

Use the returned `csrfToken` for state-changing requests:

```bash
curl -b cookies.txt \
  -X POST http://localhost:3000/api/v1/disasters/admin/pipeline/run \
  -H "x-csrf-token: YOUR_CSRF_TOKEN"
```

## Subscribers

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `POST` | `/subscribers` | Public | Subscribe with double opt-in |
| `GET` | `/subscribers/confirm?token=...` | Public | Confirm a subscription |
| `GET` | `/subscribers/unsubscribe?token=...` | Public | Unsubscribe |

Subscribe request:

```json
{
  "email": "citizen@example.com"
}
```

The subscribe response is always neutral, which prevents email enumeration:

```json
{
  "message": "If the address is valid, a confirmation email has been sent."
}
```

Notes:

- Subscribe is rate-limited (default 5 requests per 60 seconds).
- Confirmation and unsubscribe links are generated under `FRONTEND_URLS[0]`.
- Unsubscribe works for both pending and active subscribers.

## Public disasters

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/disasters?country=Nepal&limit=50` | Public | List approved disasters |

Query parameters:

- `country`: `all`, `Nepal`, `India`, or `China`; default `all`
- `limit`: `1` to `100`; default `50`

Public feed items include id, title, type, country, location, event date, summary, sources, urgency, and `sentAt`.

Example:

```bash
curl "http://localhost:3000/api/v1/disasters?country=all&limit=50"
```

This is the endpoint used by both the React citizen feed and the Android app.

## Admin disasters

All admin disaster routes require an `ADMIN` session.

| Method | Path | CSRF | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/disasters/admin` | No | List disasters for review |
| `POST` | `/disasters/admin/pipeline/run` | Yes | Queue a manual pipeline run |
| `GET` | `/disasters/admin/stream` | No | SSE live updates |
| `GET` | `/disasters/admin/:id` | No | Get one disaster |
| `POST` | `/disasters/admin/:id/decision` | Yes | Approve, hold, or restore |
| `GET` | `/disasters/admin/:id/dispatches` | No | List mail dispatches |

Admin list query parameters:

- `status`: `PENDING_REVIEW`, `APPROVED`, or `HELD`
- `country`: `all`, `Nepal`, `India`, or `China`

Decision request:

```json
{
  "decision": "APPROVE"
}
```

Allowed values: `APPROVE`, `HOLD`, `RESTORE`.

Pipeline run response:

```json
{
  "jobId": "job-id-or-null"
}
```

## Server-Sent Events

Endpoint: `GET /api/v1/disasters/admin/stream`

- Auth: admin session cookie
- Transport: `text/event-stream`
- Heartbeat: every 25 seconds
- Client retry hint: 5 seconds

Example:

```bash
curl -N -b cookies.txt \
  http://localhost:3000/api/v1/disasters/admin/stream
```

Events:

| Event | Payload |
| ----- | ------- |
| `disaster.created` | `{ "type": "disaster.created", "disaster": { ... } }` |
| `disaster.updated` | `{ "type": "disaster.updated", "disaster": { ... } }` |
| `pipeline.completed` | `{ "type": "pipeline.completed", "summary": { "scanned": 0, "verified": 0, "inserted": 0, "skipped": 0 } }` |
| `pipeline.failed` | `{ "type": "pipeline.failed", "message": "..." }` |
| `heartbeat` | `{ "at": "..." }` |

`EventSource` relies on the session cookie and cannot send custom auth headers, so the admin must sign in first. SSE fan-out is in-memory today.

## Status and error handling

- Successful reads return `200`.
- Successful deletes or no-content responses return `204`.
- Validation failures return `400` with a message.
- Missing or invalid sessions return `401`.
- Missing CSRF token or wrong role returns `403`.
- Rate limiting returns `429`.
- The web and mobile clients read the JSON `message` field when present.

The Android client maps `400`, `429`, and other failures to typed subscription outcomes; see [Mobile app](mobile-app.md).
