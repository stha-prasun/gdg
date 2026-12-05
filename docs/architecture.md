# Architecture

Disaster Watch is a monorepo with three applications and shared infrastructure:

- A **NestJS API** (`Backend/`) that runs the discovery pipeline, stores data, manages sessions, sends mail, and exposes public and admin routes.
- A **React web app** (`Frontend/`) with a citizen feed and an admin review dashboard.
- A **native Android app** (`Mobile/`) that gives citizens the verified feed on mobile. It has no admin features.
- **PostgreSQL** for durable state and **Redis** for sessions, rate limits, deduplication, and BullMQ.

## System diagram

```text
                         +----------------------+
                         |  Scheduled / manual  |
                         |  pipeline trigger    |
                         +----------+-----------+
                                    |
                                    v
+-------------+   +----------------+----------------+   +------------------+
| Tavily news |-->| SearchDisasterAgent             |-->| VerifyDisaster   |
| USGS quakes |   | Groq search model + filters     |   | Agent + checks   |
+-------------+   +----------------+----------------+   +--------+---------+
                                    |                             |
                                    v                             v
                         +----------+-----------+      +----------+----------+
                         | ClassifyUrgencyAgent |      | Reject weak events  |
                         | NLI + deterministic  |      +---------------------+
                         +----------+-----------+
                                    |
                                    v
                         +----------+-----------+
                         | PostgreSQL disaster  |
                         | PENDING_REVIEW       |
                         +----------+-----------+
                                    |
                    +---------------+---------------+
                    |                               |
                    v                               v
          +---------+---------+           +---------+----------+
          | Admin alert email |           | Admin dashboard    |
          | BullMQ mail queue |           | + SSE live updates |
          +-------------------+           +---------+----------+
                                                    |
                                             APPROVE / HOLD
                                                    |
                                                    v
                                      +-------------+-------------+
                                      | RAG safety advice         |
                                      | (optional, fail-open)     |
                                      +-------------+-------------+
                                                    |
                                                    v
                                      +-------------+-------------+
                                      | Citizen alert fan-out     |
                                      | confirmed subscribers     |
                                      +-------------+-------------+
                                                    |
                                                    v
                                      +-------------+-------------+
                                      | BullMQ mail queue         |
                                      | Resend or SMTP            |
                                      +-------------+-------------+
```

## Responsibilities by application

### Backend (`Backend/`)

NestJS 11 with URI versioning (`/api/v1`). The main modules are:

| Module | Responsibility |
| ------ | -------------- |
| `auth` | Admin login/logout, Redis sessions, CSRF tokens, role guard |
| `disaster` | Public feed, admin queue, agents, pipeline, SSE stream |
| `subscriber` | Double opt-in email subscriptions |
| `mail` | Providers, templates, BullMQ processor, dispatch log |
| `queue` | BullMQ root configuration and queue constants |
| `rag` | Safety-advice retrieval and synthesis |
| `redis` | Shared `ioredis` service |
| `prisma` | Schema, Prisma service, generated client |

Supporting code lives in `Backend/src/common/` (guards, sessions, helpers, Bloom filter).

### Frontend (`Frontend/`)

React 19 + Vite + Redux Toolkit. Routes:

| Path | Page |
| ---- | ---- |
| `/` | Citizen feed and subscription form |
| `/admin/login` | Admin sign-in |
| `/admin` | Protected admin review dashboard |
| `*` | Redirect to `/` |

The admin dashboard receives live updates over SSE and can trigger a pipeline run. The citizen feed is read-only.

### Mobile (`Mobile/`)

Android app built with Kotlin and Jetpack Compose. It consumes the public API only:

- `GET /api/v1/disasters`
- `POST /api/v1/subscribers`

It refreshes on launch, on pull-to-refresh, and on returning to the foreground when the feed is stale. It does not use SSE and has no admin surface. See [Mobile app](mobile-app.md).

## Request boundaries

- **Public routes** — disaster feed and subscriber flows. No session required.
- **Admin routes** — session required, plus `x-csrf-token` for state-changing requests.
- **SSE** — admin only, authenticated by the session cookie.

## Data flow (happy path)

1. A BullMQ schedule (or an admin click) runs the pipeline.
2. Agents search, verify, and classify candidate events.
3. New events are stored as `PENDING_REVIEW`.
4. The admin is emailed and the dashboard is updated over SSE.
5. The admin approves, holds, or restores an event.
6. Approval optionally generates RAG safety advice and queues citizen emails.
7. Approved events appear in the public feed consumed by the web and Android apps.

## Infrastructure

| Service | Purpose | Default host port |
| ------- | ------- | ----------------- |
| PostgreSQL 17 | Source of truth | `5433` |
| Redis 7 | Sessions, rate limits, Bloom filter, BullMQ | `6380` |

Both are defined in `docker/docker-compose.yml`.

## Design boundaries and known constraints

- SSE fan-out is in-memory, so the current design targets a single API instance. Multi-instance deployments need a shared bus such as Redis pub/sub.
- The public feed is not streamed; only the admin dashboard receives live events.
- The Android app is a read-mostly client and intentionally omits the admin experience.
- RAG uses a prebuilt static index that must be rebuilt when the source guide changes.

See [Disaster pipeline and RAG](disaster-pipeline.md) for pipeline detail and [Authentication and security](security.md) for trust boundaries.
