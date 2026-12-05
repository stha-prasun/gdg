# Disaster Watch

Disaster Watch is a full-stack disaster monitoring and alerting platform for Nepal, India, and China. It discovers recent natural disasters from news and USGS sources, verifies and classifies them with AI agents, lets an admin approve or hold each event, and emails verified alerts to subscribed citizens.

The project is a monorepo with a NestJS API, a React admin and citizen frontend, a native Android citizen app, PostgreSQL, Redis, BullMQ workers, and an optional retrieval-augmented generation (RAG) layer for safety advice.

A native Android app brings the same verified citizen feed to mobile. It is the citizen experience only; admin review and approval stay on the web dashboard.

## Table of Contents

- [What It Does](#what-it-does)
- [Key Features](#key-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Repository Layout](#repository-layout)
- [Data Model](#data-model)
- [Disaster Pipeline](#disaster-pipeline)
- [Mail and Deduplication](#mail-and-deduplication)
- [RAG Safety Advice](#rag-safety-advice)
- [Real-Time Admin Updates](#real-time-admin-updates)
- [Authentication and Security](#authentication-and-security)
- [API Reference](#api-reference)
- [Local Development](#local-development)
- [Environment Variables](#environment-variables)
- [Database and Prisma](#database-and-prisma)
- [Queues and Scheduling](#queues-and-scheduling)
- [Frontend](#frontend)
- [Mobile App](#mobile-app)
- [Testing and Quality](#testing-and-quality)
- [Build and Production](#build-and-production)
- [Troubleshooting](#troubleshooting)
- [Known Limitations](#known-limitations)
- [Collaborators](#collaborators)
- [Documentation Index](#documentation-index)

## What It Does

1. A scheduled or manual pipeline searches for recent disasters in Nepal, India, and China.
2. Search and verification agents extract candidate events, cross-check sources, and reject weak reports.
3. An urgency classifier assigns `moderate`, `high`, or `critical`.
4. Verified events are stored as `PENDING_REVIEW` and the admin receives an email alert.
5. An admin approves, holds, or restores each event from the dashboard.
6. Approval generates optional safety advice and queues citizen alert emails for confirmed subscribers.
7. Approved events appear on the public citizen feed.
8. The admin dashboard receives live updates over Server-Sent Events (SSE).

The public feed is read-only. Real-time streaming is currently admin-only.

## Key Features

- Multi-agent disaster discovery using Groq, Tavily, and USGS.
- Deterministic verification rules plus AI verification.
- Zero-shot urgency classification with `transformers.js`.
- SHA-256 event fingerprints to prevent duplicate disasters.
- Admin review queue with approve, hold, and restore transitions.
- Live admin updates over SSE.
- Double opt-in citizen subscriptions.
- Email alerts through Resend or SMTP/Nodemailer.
- BullMQ retries with exponential backoff.
- Database-level mail idempotency.
- Redis-backed Bloom filter for fast citizen-alert deduplication.
- RAG-generated "What to do now" safety actions from the Nepal disaster guide.
- Redis-backed sessions, CSRF protection, role checks, and rate limiting.
- Redux Toolkit frontend state.
- Native Android citizen app built with Kotlin and Jetpack Compose.
- Country filters, dispatch detail, source links, and email subscription on mobile.
- Pull-to-refresh, light/dark theme, and offline sample fallback in the app.
- Swagger/OpenAPI documentation.
- Docker Compose for PostgreSQL and Redis.

## Architecture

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

Redis is used for sessions, rate-limit counters, the Bloom filter, and BullMQ. PostgreSQL is the source of truth for disasters, subscribers, and mail dispatch logs.

## Tech Stack

| Area                  | Technology                                                  |
| --------------------- | ----------------------------------------------------------- |
| Backend framework     | NestJS 11                                                   |
| Backend language      | TypeScript                                                  |
| Database              | PostgreSQL 17                                               |
| ORM                   | Prisma 7 with the PostgreSQL adapter                        |
| Cache / queue backend | Redis 7                                                     |
| Background jobs       | BullMQ via `@nestjs/bullmq`                                 |
| AI / search           | Groq, Tavily, USGS, `@langchain/groq`, `@langchain/tavily`  |
| Local ML              | `@huggingface/transformers` (NLI and RAG embeddings)        |
| Validation            | `class-validator`, `class-transformer`, Zod                 |
| Auth                  | Redis-backed session cookies, CSRF tokens, admin role guard |
| Mail                  | Resend or Nodemailer SMTP                                   |
| API docs              | Swagger / OpenAPI                                           |
| Frontend              | React 19, Vite 8, TypeScript 6                              |
| Frontend state        | Redux Toolkit 2, React Redux 9                              |
| Routing               | React Router 8                                              |
| Styling               | Tailwind CSS 3                                              |
| Mobile                | Android, Kotlin 2.2, Jetpack Compose, Material 3            |
| Mobile build          | Gradle Kotlin DSL, minSdk 26, targetSdk 37, Java 17         |
| Tooling               | Biome, Lefthook, Commitlint, Jest, Gradle, Docker Compose   |

## Repository Layout

```text
gdg/
  Backend/
    prisma/
      migrations/                 # Committed Prisma migrations
      seed.ts                     # Admin user seed
    scripts/
      build-rag-index.ts          # Offline RAG index builder
    src/
      app.module.ts
      main.ts
      common/                     # Sessions, guards, Redis, Bloom filter, helpers
      module/
        auth/                     # Admin login, logout, session checks
        disaster/                 # Public feed, admin queue, agents, pipeline
        mail/                     # Mail service, providers, templates, processor
        prisma/                   # Prisma schema, service, generated client
        queue/                    # BullMQ root config and queue constants
        rag/                      # Safety advice RAG module and data
        redis/                    # Shared ioredis service
        subscriber/               # Double opt-in citizen subscriptions
      test/                       # Jest e2e tests
  Frontend/
    src/
      components/                 # Shared UI components
      hooks/                      # SSE and toast hooks
      lib/                        # API client, adapters, types, formatting, session
      pages/                      # Citizen, admin, and admin login pages
      store/                      # Redux store and slices
  Mobile/
    app/
      src/main/java/com/gdg/disasterwatch/
        data/                     # API client, models, repositories, formatting
        ui/                       # Compose screens, components, controller, theme
      src/test/                   # JVM unit tests
      src/androidTest/            # Compose UI tests
  docs/                           # Project documentation (see docs/README.md)
  docker/
    docker-compose.yml            # PostgreSQL and Redis
  reference/                      # Python prototype and static HTML mockups
```

`reference/` contains the original Python prototype and static HTML designs. It is not part of the running application.

## Data Model

The Prisma schema is at `Backend/src/module/prisma/schema.prisma`.

### `User`

Admin users only.

- `id`, `email`, `passwordHash`, `role`
- `role` is currently only `ADMIN`
- Created by the seed script; there is no public registration

### `Disaster`

Verified disaster records.

- `title`, `type`, `country`, `location`, `eventDate`, `summary`
- `sources`, `verification`, and `urgency` are JSON fields
- `urgencyLevel`: `MODERATE`, `HIGH`, `CRITICAL`
- `status`: `PENDING_REVIEW`, `APPROVED`, `HELD`
- `fingerprint` is unique and prevents duplicate events
- `decidedAt` and `decidedByUserId` record the admin decision
- Indexed by status/urgency and country/event date

### `DisasterSubscriber`

Citizen email subscribers, separate from admin users.

- `email` is unique
- `isActive`, `confirmedAt`
- `confirmToken` and `unsubscribeToken`
- Confirmation token is cleared after confirmation
- Unsubscribe token is generated once and reused

### `DisasterAlertEmail`

Mail dispatch log and idempotency guard.

- `disasterId`, optional `subscriberId`, `recipientEmail`
- `kind`: `ADMIN_ALERT`, `CITIZEN_ALERT`, `SUBSCRIBE_CONFIRM`
- `status`: `QUEUED`, `SENT`, `FAILED`
- Tracks `attempts`, `messageId`, `lastError`, `sentAt`
- Unique constraint: `(disasterId, recipientEmail, kind)`

## Disaster Pipeline

The pipeline is implemented in `Backend/src/module/disaster/api/pipeline/`.

### Triggers

- Scheduled by BullMQ using `DISASTER_CRON`, default `0 */6 * * *` (every six hours).
- Manually triggered from the admin dashboard or `POST /api/v1/disasters/admin/pipeline/run`.
- The manual trigger still works when the cron is disabled with `DISASTER_PIPELINE_ENABLED=false`.

### Flow

1. `SearchDisasterAgent` queries Tavily news and USGS earthquakes for configured countries.
2. Candidate events are extracted with the Groq search model.
3. Recent-event rules and trusted-domain filters are applied.
4. `VerifyDisasterAgent` cross-checks each candidate with the Groq verify model and deterministic rules.
5. `ClassifyUrgencyAgent` assigns urgency using a zero-shot NLI model plus deterministic overrides.
6. Events are sorted by urgency.
7. A SHA-256 fingerprint is computed from country, type, location, event date, and normalized title.
8. New events are inserted with status `PENDING_REVIEW`.
9. Duplicate fingerprints are skipped.
10. An admin alert email is queued for each new event.

### Defaults and thresholds

- Countries: `Nepal`, `India`, `China`
- Maximum event age: `3` days
- Minimum distinct source domains: `2`
- Verification confidence threshold: `0.7`
- Borderline threshold: `0.5`
- Search model: `qwen/qwen3.8-27b`
- Verify model: `openai/gpt-oss-20b`
- NLI model: `typeform/distilbert-base-uncased-mnli`

### Status transitions

| Decision  | Allowed from             | Result                            |
| --------- | ------------------------ | --------------------------------- |
| `APPROVE` | `PENDING_REVIEW`, `HELD` | `APPROVED`, citizen alerts queued |
| `HOLD`    | `PENDING_REVIEW`         | `HELD`                            |
| `RESTORE` | `HELD`                   | `PENDING_REVIEW`                  |

Approval generates safety advice once, then fans out citizen alerts to all confirmed active subscribers.

## Mail and Deduplication

Mail is implemented in `Backend/src/module/mail/`.

### Mail types

1. Admin alert when a new disaster is inserted.
2. Citizen alert after an admin approves a disaster.
3. Subscription confirmation after a citizen subscribes.

### Providers

Selected with `MAIL_PROVIDER`:

- `resend` (default)
- `nodemailer`

If the selected provider is not configured, the app logs a warning and mail jobs fail until credentials are set.

### Admin alert recipient

The admin alert goes to `SEED_ADMIN_EMAIL`, falling back to `RESEND_TO_EMAIL`. If neither is set, the alert is skipped.

### Queue behavior

- Mail queue name: `disaster-mail`
- Job name: `send`
- Attempts: `QUEUE_MAIL_ATTEMPTS`, default `5`
- Backoff: exponential, base `QUEUE_MAIL_BACKOFF_MS`, default `5000`
- Completed jobs are kept for 1 day; failed jobs for 7 days

### Idempotency

- Job IDs:
  - Admin: `admin:<disasterId>`
  - Citizen: `citizen:<disasterId>:<subscriberId>`
  - Confirmation: `confirm:<subscriberId>:<tokenPrefix>`
- The database unique constraint `(disasterId, recipientEmail, kind)` is the final duplicate guard.
- Citizen alerts also use a Redis-backed Bloom filter as a fast negative check.
- Bloom filter defaults:
  - `BLOOM_FILTER_BITS=4194304`
  - `BLOOM_FILTER_HASHES=7`
  - `BLOOM_FILTER_TTL_SECONDS=2592000` (30 days)
- The Bloom filter is an optimization, not the source of truth. False positives fall through to the database check, so legitimate mail is not suppressed.
- If Redis is unavailable, the Bloom filter fails open and the database still prevents duplicates.
- Admin alerts use the database path only; confirmation emails have no disaster dispatch log.

### Dispatch log

`GET /api/v1/disasters/admin/:id/dispatches` returns recipient, kind, status, attempts, provider message ID, last error, and timestamps.

## RAG Safety Advice

RAG is implemented in `Backend/src/module/rag/`.

### Purpose

Citizen alert emails can include a short "What to do now" section generated from the Nepal Disaster Safety and Response Guide PDF.

### Flow

1. The PDF is ingested offline by `Backend/scripts/build-rag-index.ts`.
2. Text is chunked by guide section and phase (`OVERVIEW`, `BEFORE`, `DURING`, `AFTER`, `ADDITIONAL`).
3. Chunks are embedded with `sentence-transformers/all-MiniLM-L6-v2`.
4. The index is written to `Backend/src/module/rag/data/nepal-disaster-guide.index.json`.
5. On approval, the disaster title, type, summary, location, and country form a query.
6. The most relevant `DURING` chunks are retrieved by cosine similarity.
7. Groq converts the context into 3-5 short imperative actions.
8. If Groq fails or context is weak, an extractive fallback is used.
9. If RAG fails entirely, the citizen alert is still sent without safety advice.

### Important behavior

- Safety advice is only added to citizen alerts.
- Advice is generated once per approval and shared across subscribers.
- Advice is not persisted in the database.
- RAG is enabled by default; set `RAG_ENABLED=false` to disable it.
- There is no public RAG question-answering endpoint.
- The index is committed; rebuild it when the source PDF changes.

Rebuild the index:

```bash
cd Backend
npm run rag:index
```

The first run may download the embedding model. The first pipeline run may also download the NLI model.

## Real-Time Admin Updates

The admin dashboard uses Server-Sent Events.

- Endpoint: `GET /api/v1/disasters/admin/stream`
- Auth: admin session cookie
- Transport: `text/event-stream`
- Heartbeat: every 25 seconds
- Client retry hint: 5 seconds

### Events

| Event                | Payload                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------- |
| `disaster.created`   | `{ "type": "disaster.created", "disaster": { ... } }`                                                       |
| `disaster.updated`   | `{ "type": "disaster.updated", "disaster": { ... } }`                                                       |
| `pipeline.completed` | `{ "type": "pipeline.completed", "summary": { "scanned": 0, "verified": 0, "inserted": 0, "skipped": 0 } }` |
| `pipeline.failed`    | `{ "type": "pipeline.failed", "message": "..." }`                                                           |
| `heartbeat`          | `{ "at": "..." }`                                                                                           |

The frontend uses `EventSource` with credentials and updates Redux state. The admin page shows a live, connecting, or reconnecting indicator.

SSE state is currently in-memory. A multi-instance deployment would need Redis pub/sub or another shared event bus.

## Authentication and Security

### Admin auth

- Session-based auth, not JWT.
- Session data is stored in Redis.
- Cookie name: `SESSION_COOKIE_NAME`, default `gdg_session`
- Cookie is `httpOnly`, `sameSite` configurable, `secure` configurable.
- Idle TTL: 7 days by default.
- Absolute TTL: 30 days by default.
- CSRF token is returned on login and `/auth/me`.
- State-changing admin requests require `x-csrf-token`.
- Admin role is required for admin disaster routes.

### Rate limits

Redis-backed throttling:

- Login: 10 requests per 60 seconds by default.
- Subscribe: 5 requests per 60 seconds by default.

### Subscriber security

- Email normalization and validation.
- Neutral subscribe response prevents email enumeration.
- Double opt-in confirmation token.
- Permanent unsubscribe token.
- Unsubscribe works for pending and active subscribers.

### Password policy

Seed admin passwords must be:

- At least 12 characters.
- At most 72 UTF-8 bytes.

### CORS

Allowed origins come from `FRONTEND_URLS` as a comma-separated list. Credentials are enabled, and `x-csrf-token` plus `Last-Event-ID` are allowed headers.

## API Reference

Base URL: `http://localhost:3000/api/v1`

Swagger UI: `http://localhost:3000/api/docs`

All routes use URI versioning with version `1`.

### Auth

| Method | Path           | Auth    | CSRF | Description                            |
| ------ | -------------- | ------- | ---- | -------------------------------------- |
| `POST` | `/auth/login`  | Public  | No   | Authenticate and create a session      |
| `POST` | `/auth/logout` | Session | Yes  | Destroy the current session            |
| `GET`  | `/auth/me`     | Session | No   | Return the current user and CSRF token |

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

### Subscribers

| Method | Path                                 | Auth   | Description                  |
| ------ | ------------------------------------ | ------ | ---------------------------- |
| `POST` | `/subscribers`                       | Public | Subscribe with double opt-in |
| `GET`  | `/subscribers/confirm?token=...`     | Public | Confirm a subscription       |
| `GET`  | `/subscribers/unsubscribe?token=...` | Public | Unsubscribe                  |

Subscribe request:

```json
{
  "email": "citizen@example.com"
}
```

Subscribe response is always neutral:

```json
{
  "message": "If the address is valid, a confirmation email has been sent."
}
```

### Public disasters

| Method | Path                                | Auth   | Description             |
| ------ | ----------------------------------- | ------ | ----------------------- |
| `GET`  | `/disasters?country=Nepal&limit=50` | Public | List approved disasters |

Query parameters:

- `country`: `all`, `Nepal`, `India`, or `China`; default `all`
- `limit`: `1` to `100`; default `50`

Public feed items include id, title, type, country, location, event date, summary, sources, urgency, and `sentAt`.

### Admin disasters

All admin disaster routes require an `ADMIN` session.

| Method | Path                              | CSRF | Description                 |
| ------ | --------------------------------- | ---- | --------------------------- |
| `GET`  | `/disasters/admin`                | No   | List disasters for review   |
| `POST` | `/disasters/admin/pipeline/run`   | Yes  | Queue a manual pipeline run |
| `GET`  | `/disasters/admin/stream`         | No   | SSE live updates            |
| `GET`  | `/disasters/admin/:id`            | No   | Get one disaster            |
| `POST` | `/disasters/admin/:id/decision`   | Yes  | Approve, hold, or restore   |
| `GET`  | `/disasters/admin/:id/dispatches` | No   | List mail dispatches        |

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

SSE example:

```bash
curl -N -b cookies.txt \
  http://localhost:3000/api/v1/disasters/admin/stream
```

## Local Development

### Prerequisites

- Node.js 20.19+ or 22.12+ recommended
- npm
- Docker Desktop or compatible Docker Compose
- Groq API key
- Tavily API key
- Resend API key or SMTP credentials

### 1. Install dependencies

This is not an npm workspace. Install in each package.

```bash
npm install
npm install --prefix Backend
npm install --prefix Frontend
```

Root install installs Biome, Lefthook, and Commitlint. Backend install runs `prisma generate` via `postinstall`.

### 2. Start infrastructure

```bash
docker compose -f docker/docker-compose.yml up -d
```

Services:

| Service       | Container      | Host port | Credentials                                         |
| ------------- | -------------- | --------- | --------------------------------------------------- |
| PostgreSQL 17 | `gdg-postgres` | `5433`    | user `gdg`, password `gdg_password`, database `gdg` |
| Redis 7       | `gdg-redis`    | `6380`    | no password                                         |

Data is stored in Docker volumes.

### 3. Create environment files

```bash
cp Backend/.env.example Backend/.env
cp Frontend/.env.example Frontend/.env
```

On Windows PowerShell, use `Copy-Item` instead of `cp`.

Edit `Backend/.env` and set at least:

- `DATABASE_URL`
- `REDIS_URL`
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`
- `FRONTEND_URLS`
- `GROQ_API_KEY`
- `TAVILY_API_KEY`
- `MAIL_PROVIDER` and the matching mail credentials

The example values match the Docker Compose ports.

### 4. Run migrations and seed

```bash
cd Backend
npm run prisma:migrate
npm run prisma:seed
```

The seed upserts the admin user. The password must be at least 12 characters and at most 72 bytes.

### 5. Start the API

```bash
cd Backend
npm run start:dev
```

API: `http://localhost:3000/api/v1`

Swagger: `http://localhost:3000/api/docs`

### 6. Start the frontend

In another terminal:

```bash
cd Frontend
npm run dev
```

Frontend: `http://localhost:5173`

### 7. Sign in

Open `http://localhost:5173/admin/login` and use the seeded admin credentials.

### 8. Start the Android app (optional)

Open `Mobile/` in Android Studio and run the `app` configuration on an emulator or device, or:

```bash
cd Mobile
./gradlew installDebug
```

The default debug build talks to `http://10.0.2.2:3000/api/v1`, the emulator alias for the host machine's `localhost`. For a physical device, point it at your machine's LAN IP:

```bash
./gradlew installDebug -Pdisasterwatch.apiBaseUrl=http://192.168.1.10:3000/api/v1
```

The app is citizen-facing only; admin actions are performed in the web dashboard.

### Optional: rebuild the RAG index

```bash
cd Backend
npm run rag:index
```

### Optional: run the pipeline manually

Use the "Search now" button in the admin dashboard, or:

```bash
curl -b cookies.txt \
  -X POST http://localhost:3000/api/v1/disasters/admin/pipeline/run \
  -H "x-csrf-token: YOUR_CSRF_TOKEN"
```

## Environment Variables

Backend variables are documented in `Backend/.env.example`. Frontend variables are in `Frontend/.env.example`.

### Core

| Variable              | Default / example                                                | Purpose                                                          |
| --------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`        | `postgresql://gdg:gdg_password@localhost:5433/gdg?schema=public` | PostgreSQL connection                                            |
| `REDIS_URL`           | `redis://localhost:6380`                                         | Redis connection for sessions, rate limits, Bloom filter, BullMQ |
| `PORT`                | `3000`                                                           | API port                                                         |
| `API_PREFIX`          | `api`                                                            | Global API prefix                                                |
| `API_DEFAULT_VERSION` | `1`                                                              | Default URI version                                              |
| `FRONTEND_URLS`       | `http://localhost:5173`                                          | Comma-separated CORS origins and first frontend base URL         |
| `SWAGGER_ENABLED`     | `true`                                                           | Enable or disable Swagger                                        |
| `SWAGGER_PATH`        | `api/docs`                                                       | Swagger UI path                                                  |

### Auth and sessions

| Variable                       | Default / example   | Purpose                                    |
| ------------------------------ | ------------------- | ------------------------------------------ |
| `SEED_ADMIN_EMAIL`             | `admin@example.com` | Seed admin email and admin alert recipient |
| `SEED_ADMIN_PASSWORD`          | `CHANGE_ME`         | Seed admin password, minimum 12 characters |
| `BCRYPT_ROUNDS`                | `12`                | Password hashing rounds                    |
| `SESSION_IDLE_TTL_SECONDS`     | `604800`            | Session idle TTL                           |
| `SESSION_ABSOLUTE_TTL_SECONDS` | `2592000`           | Session absolute TTL                       |
| `SESSION_COOKIE_NAME`          | `gdg_session`       | Session cookie name                        |
| `SESSION_COOKIE_SECURE`        | `false`             | Set `true` behind HTTPS                    |
| `SESSION_COOKIE_SAME_SITE`     | `lax`               | `lax`, `strict`, or `none`                 |

### Rate limits

| Variable                     | Default | Purpose                     |
| ---------------------------- | ------- | --------------------------- |
| `LOGIN_RATE_LIMIT`           | `10`    | Login requests per TTL      |
| `LOGIN_RATE_TTL_SECONDS`     | `60`    | Login rate-limit window     |
| `SUBSCRIBE_RATE_LIMIT`       | `5`     | Subscribe requests per TTL  |
| `SUBSCRIBE_RATE_TTL_SECONDS` | `60`    | Subscribe rate-limit window |

### Disaster monitoring

| Variable                    | Default / example                       | Purpose                   |
| --------------------------- | --------------------------------------- | ------------------------- |
| `GROQ_API_KEY`              | empty                                   | Groq API key              |
| `GROQ_SEARCH_MODEL`         | `qwen/qwen3.8-27b`                      | Search/extraction model   |
| `GROQ_VERIFY_MODEL`         | `openai/gpt-oss-20b`                    | Verification model        |
| `TAVILY_API_KEY`            | empty                                   | Tavily news search key    |
| `MAX_AGE_DAYS`              | `3`                                     | Maximum event age         |
| `DISASTER_COUNTRIES`        | `Nepal,India,China`                     | Active countries          |
| `DISASTER_CRON`             | `0 */6 * * *`                           | Pipeline schedule         |
| `DISASTER_PIPELINE_ENABLED` | `true`                                  | Enable scheduled pipeline |
| `NLI_MODEL`                 | `typeform/distilbert-base-uncased-mnli` | Urgency NLI model         |
| `NLI_DEVICE`                | `cpu`                                   | NLI device                |

### RAG

| Variable              | Default / example                        | Purpose                           |
| --------------------- | ---------------------------------------- | --------------------------------- |
| `RAG_ENABLED`         | `true`                                   | Enable RAG safety advice          |
| `RAG_EMBEDDING_MODEL` | `sentence-transformers/all-MiniLM-L6-v2` | Embedding model                   |
| `RAG_DEVICE`          | `cpu`                                    | Embedding device                  |
| `RAG_TOP_K`           | `4`                                      | Number of chunks to retrieve      |
| `GROQ_RAG_MODEL`      | `openai/gpt-oss-20b`                     | Model for safety advice synthesis |

### Mail

| Variable            | Default / example    | Purpose                  |
| ------------------- | -------------------- | ------------------------ |
| `MAIL_PROVIDER`     | `resend`             | `resend` or `nodemailer` |
| `MAIL_FROM_EMAIL`   | `alerts@example.com` | Sender email             |
| `MAIL_FROM_NAME`    | `Disaster Watch`     | Sender name              |
| `RESEND_API_KEY`    | empty                | Resend API key           |
| `RESEND_FROM_EMAIL` | empty                | Resend sender override   |
| `RESEND_TO_EMAIL`   | empty                | Admin recipient fallback |
| `SMTP_HOST`         | empty                | SMTP host                |
| `SMTP_PORT`         | `587`                | SMTP port                |
| `SMTP_USER`         | empty                | SMTP username            |
| `SMTP_PASS`         | empty                | SMTP password            |
| `SMTP_SECURE`       | `false`              | SMTP TLS mode            |

### Queues and Bloom filter

| Variable                    | Default   | Purpose                 |
| --------------------------- | --------- | ----------------------- |
| `QUEUE_MAIL_ATTEMPTS`       | `5`       | Mail job attempts       |
| `QUEUE_MAIL_BACKOFF_MS`     | `5000`    | Mail backoff base       |
| `QUEUE_PIPELINE_ATTEMPTS`   | `2`       | Pipeline job attempts   |
| `QUEUE_PIPELINE_BACKOFF_MS` | `10000`   | Pipeline backoff base   |
| `BLOOM_FILTER_BITS`         | `4194304` | Bloom filter bit size   |
| `BLOOM_FILTER_HASHES`       | `7`       | Bloom filter hash count |
| `BLOOM_FILTER_TTL_SECONDS`  | `2592000` | Bloom filter TTL        |

### Frontend

| Variable       | Default                        | Purpose              |
| -------------- | ------------------------------ | -------------------- |
| `VITE_API_URL` | `http://localhost:3000/api/v1` | Backend API base URL |

## Database and Prisma

- Schema: `Backend/src/module/prisma/schema.prisma`
- Config: `Backend/prisma.config.ts`
- Migrations: `Backend/prisma/migrations`
- Generated client: `Backend/src/module/prisma/generated` (gitignored)
- Seed: `Backend/prisma/seed.ts`

Useful commands, run from `Backend`:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run prisma:studio
```

For production, use:

```bash
npx prisma migrate deploy
```

The generated Prisma client is created on install and before build.

## Queues and Scheduling

BullMQ configuration is in `Backend/src/module/queue/`.

### Queues

| Queue               | Job    | Producer                   | Consumer                    |
| ------------------- | ------ | -------------------------- | --------------------------- |
| `disaster-pipeline` | `run`  | Scheduler or admin trigger | `DisasterPipelineProcessor` |
| `disaster-mail`     | `send` | `MailService`              | `MailProcessor`             |

### Scheduling

- Scheduler ID: `disaster-pipeline-cron`
- Default cron: `0 */6 * * *`
- Disabled with `DISASTER_PIPELINE_ENABLED=false`
- Manual pipeline trigger still works when disabled

### Retries

- Mail: `QUEUE_MAIL_ATTEMPTS` (default 5), exponential backoff from `QUEUE_MAIL_BACKOFF_MS`
- Pipeline: `QUEUE_PIPELINE_ATTEMPTS` (default 2), exponential backoff from `QUEUE_PIPELINE_BACKOFF_MS`

BullMQ uses its own Redis connection and does not reuse the shared `RedisService` client.

## Frontend

The frontend is a Vite single-page application.

### Routes

| Path           | Page                               |
| -------------- | ---------------------------------- |
| `/`            | Citizen feed and subscription form |
| `/citizen`     | Redirects to `/`                   |
| `/admin/login` | Admin sign-in                      |
| `/admin`       | Protected admin review dashboard   |
| `*`            | Redirects to `/`                   |

### State

Redux Toolkit slices:

- `auth`: login, logout, session refresh, CSRF token
- `disasters`: public feed, admin queue, decisions, pipeline state, SSE updates
- `subscribers`: subscribe form state

The auth/CSRF session is cached in `sessionStorage` under `dw-admin-session`.

### API client

`Frontend/src/lib/api.ts`:

- Uses `VITE_API_URL`
- Sends `credentials: "include"`
- Adds `x-csrf-token` to non-GET requests
- Handles JSON errors and `204 No Content`

### Admin live updates

`Frontend/src/hooks/useAdminDisasterStream.ts`:

- Opens `EventSource` with credentials
- Listens for `disaster.created`, `disaster.updated`, `pipeline.completed`, and `pipeline.failed`
- Updates Redux and refreshes the admin queue
- Reconnects automatically through `EventSource`

### Styling

Tailwind CSS with custom CSS variables for paper, surface, ink, muted, line, accent, and accent ink. Fonts are Bricolage Grotesque and IBM Plex Sans.

## Mobile App

The `Mobile/` directory contains a native Android app for citizens, written in Kotlin with Jetpack Compose and Material 3. It is a thin, read-mostly client over the public API.

### Scope

- Shows the approved citizen feed for Nepal, India, and China.
- Country filter chips with per-country counts.
- Lead dispatch card plus an "Earlier verified updates" list.
- Dispatch detail with urgency, verification confidence, summary, and source links.
- Email alert subscription using the public subscriber endpoint.
- Pull-to-refresh, light/dark theme toggle, and accessibility semantics.
- Falls back to bundled sample dispatches when the live API is unreachable.

The app does **not** include the admin experience. There is no admin login, review queue, pipeline trigger, or dispatch log on mobile. Those remain on the React web dashboard.

### Architecture

| Layer          | Location                                        | Responsibility                                    |
| -------------- | ----------------------------------------------- | ------------------------------------------------- |
| UI             | `ui/screens`, `ui/components`, `ui/theme`       | Compose screens, shared components, and theming   |
| State holder   | `ui/DisasterWatchController.kt`                 | Pure Kotlin state, filtering, theme, subscription |
| Repository     | `data/RemoteDisasterRepository.kt`              | Live feed, fallback data, refresh status          |
| API client     | `data/DisasterWatchApiClient.kt`                | `HttpURLConnection` calls to the public endpoints |
| Models/mapping | `data/Disaster.kt`, `data/DisasterDtoMapper.kt` | Domain types and JSON parsing                     |

It uses no third-party networking library beyond the Android/JDK standard library, and the controller has no Android framework dependencies so it can be unit tested on the JVM.

### Endpoints used

- `GET /api/v1/disasters?country=<all|Nepal|India|China>&limit=50`
- `POST /api/v1/subscribers`

### Configuration

The API base URL is compiled into `BuildConfig.API_BASE_URL` from the Gradle property `disasterwatch.apiBaseUrl`. It defaults to the Android emulator loopback address `http://10.0.2.2:3000/api/v1`, which reaches a backend running on the host.

```bash
cd Mobile
./gradlew assembleDebug -Pdisasterwatch.apiBaseUrl=http://10.0.2.2:3000/api/v1
```

On Windows PowerShell use `.\gradlew.bat` instead.

A development build pointed at `10.0.2.2`, `localhost`, or a LAN IP requests the Android 16+ `ACCESS_LOCAL_NETWORK` permission automatically. A release build pointed at a public HTTPS host does not ask.

### Build and run

- Open `Mobile/` in Android Studio, or use the Gradle wrapper.
- Requires JDK 17 and an Android SDK with API 37 (compile/target); `minSdk` is 26.
- `assembleDebug` builds an APK; `installDebug` installs it on a running emulator or device.

### Tests

```bash
cd Mobile
./gradlew testDebugUnitTest
./gradlew connectedDebugAndroidTest
```

The JVM tests cover JSON parsing, DTO mapping, feed selection, the repository, and the controller. The instrumented test covers the citizen feed UI.

## Testing and Quality

### Backend

```bash
cd Backend
npm test
npm run test:watch
npm run test:cov
npm run test:e2e
```

The e2e suite expects PostgreSQL, Redis, and a seeded admin user.

### Frontend

```bash
cd Frontend
npm run lint
npm run build
```

There is currently no frontend test runner.

### Mobile

```bash
cd Mobile
./gradlew testDebugUnitTest
./gradlew connectedDebugAndroidTest
./gradlew assembleDebug
```

On Windows PowerShell use `.\gradlew.bat`. Unit tests run on the JVM; connected tests need an emulator or device.

### Root tooling

```bash
npm run lint
npm run lint:fix
npm run format
```

Lefthook runs Biome on staged files before commit and Commitlint validates the commit message. Conventional commits are required.

Biome ignores generated Prisma code, migrations, docs, and the RAG index.

## Build and Production

### Backend

```bash
cd Backend
npm run build
node dist/src/main.js
```

Note: `npm run start:prod` currently points to `node dist/main`, but the build output is `dist/src/main.js`. Use the direct command above until the script is corrected.

Production checklist:

- Set `DATABASE_URL` and `REDIS_URL`.
- Run `npx prisma migrate deploy`.
- Seed the admin user once.
- Set `FRONTEND_URLS` to the real frontend origin.
- Set `SESSION_COOKIE_SECURE=true` behind HTTPS.
- Set a strong `SEED_ADMIN_PASSWORD`.
- Configure Groq and Tavily keys.
- Configure Resend or SMTP.
- Disable or protect Swagger with `SWAGGER_ENABLED=false`.
- Ensure the reverse proxy does not buffer SSE and has a long read timeout.
- Rebuild the RAG index if the source PDF changes.
- Pre-warm the NLI and embedding models or allow time for first-run downloads.

### Frontend

```bash
cd Frontend
npm run build
npm run preview
```

The build output is static and can be served by any static host or reverse proxy.

## Troubleshooting

### `P1001: Can't reach database server`

PostgreSQL is not running or `DATABASE_URL` uses the wrong port.

```bash
docker compose -f docker/docker-compose.yml up -d postgres
```

The Compose file maps PostgreSQL to host port `5433`, not `5432`.

### Redis connection errors

Start Redis:

```bash
docker compose -f docker/docker-compose.yml up -d redis
```

The Compose file maps Redis to host port `6380`.

### `401` on the admin SSE endpoint

Sign in first. `EventSource` relies on the session cookie and cannot send custom auth headers.

### `403` on admin actions

Include the CSRF header:

```http
x-csrf-token: <token from login or /auth/me>
```

### Pipeline produces no events

Check:

- `GROQ_API_KEY` and `TAVILY_API_KEY` are set.
- `DISASTER_PIPELINE_ENABLED` is not `false` if you expect the cron to run.
- The manual trigger works even when the cron is disabled.
- Groq/Tavily quotas are not exhausted.
- The first NLI model download has completed.

### Emails are not sent

Check:

- `MAIL_PROVIDER` is `resend` or `nodemailer`.
- The selected provider has all required credentials.
- `MAIL_FROM_EMAIL` is set.
- `SEED_ADMIN_EMAIL` or `RESEND_TO_EMAIL` is set for admin alerts.
- The mail queue worker is running with the API.
- The `disaster_alert_emails` table shows `FAILED` rows and `lastError`.

### Confirmation or unsubscribe link does not work

The email templates generate links under `FRONTEND_URLS[0]`:

```text
/subscribe/confirm?token=...
/subscribe/unsubscribe?token=...
```

The current React app does not define those routes. Use the API endpoints directly, or add matching frontend routes.

### `npm run start:prod` fails

Use:

```bash
node dist/src/main.js
```

### Root `npm run lint` reports issues

Root Biome checks the legacy `reference/*.html` files and some repository formatting. Use scoped lint while working:

```bash
npm --prefix Backend run lint
npm --prefix Frontend run lint
```

## Known Limitations

- SSE is in-memory and works for a single API instance. Multi-instance deployments need a shared event bus such as Redis pub/sub.
- The public citizen feed is not live; only the admin dashboard receives SSE updates.
- Confirmation and unsubscribe emails link to frontend routes that are not implemented yet.
- `npm run start:prod` has a path mismatch; use `node dist/src/main.js`.
- Root Biome lint includes legacy reference mockups and may report pre-existing issues.
- There is no browser-level E2E test suite.
- There is no public registration, password reset, or admin user management.
- The Android app is citizen-only; it has no admin login, review queue, or pipeline controls.
- The Android app does not receive push notifications. It refreshes on launch, on pull-to-refresh, and when returning to the foreground after five minutes.
- The Android app relies on the public feed and subscriber endpoints only; it does not use SSE.
- RAG uses a static prebuilt index; it must be rebuilt when the guide PDF changes.
- There are no health, metrics, or tracing endpoints yet.

## Collaborators

- **Prasun Shrestha** — [@stha-prasun](https://github.com/stha-prasun)
- **Umang** — [@UmangKan](https://github.com/UmangKan) (Collaborator)
- **Ankit** — [@Ankit0921](https://github.com/Ankit0921) (Collaborator)
- **Rehan Basnet** — [@RehanBasnet](https://github.com/RehanBasnet) (Collaborator)

## Documentation Index

Consolidated project documents live in `docs/`:

- [Documentation index](docs/README.md)
- [Architecture](docs/architecture.md)
- [Getting started](docs/getting-started.md)
- [API reference](docs/api-reference.md)
- [Database and data model](docs/database.md)
- [Disaster pipeline and RAG](docs/disaster-pipeline.md)
- [Mobile app](docs/mobile-app.md)
- [Authentication and security](docs/security.md)
- [Deployment](docs/deployment.md)
- [Contributing](docs/contributing.md)
- [Troubleshooting](docs/troubleshooting.md)

Detailed design notes also live next to each backend module:

- Auth: `Backend/src/module/auth/docs/login-implementation-plan.md`
- Disaster monitoring: `Backend/src/module/disaster/docs/disaster-monitoring-implementation-plan.md`
- Agents: `Backend/src/module/disaster/docs/agents-implementation-plan.md`
- Prisma schema plan: `Backend/src/module/disaster/docs/prisma-schema-plan.md`
- Subscribers: `Backend/src/module/subscriber/docs/subscriber-implementation-plan.md`
- Mail: `Backend/src/module/mail/docs/mail-implementation-plan.md`
- Queues: `Backend/src/module/queue/docs/queue-implementation-plan.md`
- RAG: `Backend/src/module/rag/docs/rag-implementation-plan.md`

## Reference Material

`reference/` contains the original prototype and static designs:

- `disaster_agents.py`
- `rag.py`
- `admin.html`
- `citizen.html`
- `Nepal_Disaster_Safety_and_Response_Guide.pdf`

These files are useful for understanding the original Python behavior and visual direction, but they are not part of the deployed application.
