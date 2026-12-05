# Disaster Monitoring Implementation Plan

## 1. Scope

This plan describes a multi-agent disaster monitoring feature for Nepal, India and China. It is a NestJS port of `reference/disaster_agents.py`.

The feature:

1. Searches the web (Tavily) and USGS for recently occurring natural disasters.
2. Extracts candidate events with one Groq model (search model).
3. Verifies each event with a different Groq model (verify model) plus deterministic checks.
4. Classifies urgency with a zero-shot NLI model (`typeform/distilbert-base-uncased-mnli`) and deterministic overrides.
5. Persists verified disasters and emails an informational alert to the admin (`SEED_ADMIN_EMAIL`).
6. Lets the admin approve or hold each disaster from the dashboard API.
7. On approval, queues citizen alert emails to confirmed subscribers.
8. Exposes approved disasters on a public citizen feed.

Two different Groq model families are used on purpose (search vs verify) to reduce correlated bias.

No frontend code is part of this plan. `reference/admin.html` and `reference/citizen.html` are static mockups; the API contracts below match their data shape so they can be ported to React later.

## 2. Goals and Non-Goals

### Goals

- Faithful behavior port of the Python pipeline (same filtering, verification and urgency rules).
- Background processing through BullMQ with retries and exponential backoff.
- Pluggable mail transport: Resend (default) or Nodemailer, selected through env.
- Separate persistence for citizens/subscribers, disasters and sent-mail logs.
- Admin-only decision endpoints protected by the existing session auth.

### Non-Goals

- Frontend React implementation.
- Public registration or any change to the existing `User` auth model.
- Real-time websockets or push notifications.
- Multi-language content generation.
- Editing disaster content after detection.

## 3. Current State

- NestJS 11 with URI versioning (`/api/v1`), Swagger, global `ConfigModule`.
- Prisma 7. Schema at `src/module/prisma/schema.prisma`; generated client in `src/module/prisma/generated`; migrations in `prisma/migrations`.
- Global `RedisModule` (`RedisService`) and `PrismaModule` (`PrismaService`).
- Session auth via `SessionAuthGuard` + `CsrfGuard`; `UserRole` currently only has `ADMIN`.
- No roles guard yet; this plan adds one.
- PostgreSQL on `localhost:5433`, Redis on `localhost:6380` (see `docker/docker-compose.yml`).
- Feature modules follow `src/module/<feature>/api/...` plus `docs/*.md` (see `src/module/auth`).

## 4. High-Level Flow

```text
BullMQ cron (DISASTER_CRON)  ─┐
Admin manual trigger endpoint ─┤
                               ▼
              DisasterPipelineService
                     │
        ┌────────────┼─────────────┐
        ▼            ▼             ▼
   SearchAgent   VerifyAgent   ClassifyAgent
   Groq A +      Groq B +      Transformers.js
   Tavily +      layer-1       zero-shot NLI +
   USGS          checks        deterministic floor
        └────────────┼─────────────┘
                     ▼
           Persist Disaster (PENDING_REVIEW)
                     ▼
        Enqueue admin alert mail job (SEED_ADMIN_EMAIL)
                     ▼
             Admin dashboard review
                │            │
           APPROVE         HOLD
                │            │
        status APPROVED  status HELD
                │
     Enqueue citizen alert jobs
     for confirmed subscribers
                │
        Citizen public feed
```

## 5. Target File Structure

```text
Backend/src/module/disaster/
  api/
    disaster.module.ts
    disaster.controller.ts              # public citizen feed
    admin-disaster.controller.ts        # queue, detail, decision, manual run
    disaster.service.ts
    pipeline/
      disaster-pipeline.service.ts
      disaster-pipeline.processor.ts    # BullMQ worker for the pipeline queue
    agents/
      search-disaster.agent.ts
      verify-disaster.agent.ts
      classify-urgency.agent.ts
      schemas/
        extracted-event.schema.ts
        judge-result.schema.ts
      clients/
        groq.client.ts
        tavily.client.ts
        usgs.client.ts
    constants/
      disaster.constants.ts
    dto/
      decision.dto.ts
      list-disasters-query.dto.ts
      disaster-response.dto.ts
    entities/
      disaster.entity.ts
    interface/
      disaster-repository.interface.ts
    repository/
      prisma-disaster.repository.ts
  docs/
    disaster-monitoring-implementation-plan.md
    agents-implementation-plan.md
    prisma-schema-plan.md

Backend/src/module/subscriber/
  api/
    subscriber.module.ts
    subscriber.controller.ts
    subscriber.service.ts
    constants/subscriber.constants.ts
    dto/subscribe.dto.ts
    entities/subscriber.entity.ts
    interface/subscriber-repository.interface.ts
    repository/prisma-subscriber.repository.ts
  docs/subscriber-implementation-plan.md

Backend/src/module/mail/
  api/
    mail.module.ts
    mail.service.ts
    providers/mail-provider.interface.ts
    providers/resend.provider.ts
    providers/nodemailer.provider.ts
    providers/mail-provider.factory.ts
    templates/admin-alert.template.ts
    templates/citizen-alert.template.ts
    templates/subscribe-confirm.template.ts
    constants/mail.constants.ts
    processors/mail.processor.ts
  docs/mail-implementation-plan.md

Backend/src/module/queue/
  queue.module.ts
  queue.constants.ts
  docs/queue-implementation-plan.md
```

## 6. Module Wiring

`AppModule` imports:

```ts
imports: [
  ConfigModule.forRoot({ isGlobal: true }),
  PrismaModule,
  RedisModule,
  CommonModule,
  QueueModule,
  AuthModule,
  SubscriberModule,
  MailModule,
  DisasterModule,
  // existing ThrottlerModule
]
```

- `QueueModule` is `@Global()` and owns the BullMQ root connection.
- `MailModule` registers the mail processor and exports `MailService`.
- `DisasterModule` registers the pipeline processor and imports `MailModule` and `SubscriberModule` (or resolves subscribers through the repository interface).
- `SubscriberModule` exports its repository provider for use by the disaster decision flow.

## 7. Pipeline Lifecycle and Statuses

`DisasterStatus`:

| Status | Meaning |
| --- | --- |
| `PENDING_REVIEW` | Verified + classified; admin alerted; waiting for decision |
| `APPROVED` | Admin approved; citizen emails queued; visible on public feed |
| `HELD` | Admin held back; not sent, not on public feed |

Transitions:

- Pipeline creates a new disaster as `PENDING_REVIEW` (skips duplicates by `fingerprint`).
- Admin `APPROVE` → `APPROVED`, sets `decidedAt`, `decidedByUserId`, enqueues citizen mail jobs.
- Admin `HOLD` → `HELD`, sets `decidedAt`, `decidedByUserId`.
- Held events can be moved back to `PENDING_REVIEW` via a restore decision (optional; mirrors the admin mockup).

The pipeline is idempotent per run: only newly inserted disasters trigger admin alerts.

## 8. API Contract

All routes are under the global prefix and URI version: `/api/v1`.

### Public (citizen)

```http
GET /api/v1/disasters?country=all|Nepal|India|China&limit=50
```

Returns `APPROVED` disasters, newest first by `decidedAt`. Matches the `citizen.html` feed shape.

```http
POST /api/v1/subscribers
Content-Type: application/json

{ "email": "citizen@example.com" }
```

Starts double opt-in. Returns `202 Accepted` with a neutral message (never reveals whether the email already existed).

```http
GET /api/v1/subscribers/confirm?token=<confirmToken>
GET /api/v1/subscribers/unsubscribe?token=<unsubscribeToken>
```

### Admin (session + ADMIN role + CSRF on mutations)

```http
GET  /api/v1/disasters/admin?status=PENDING_REVIEW&country=all
GET  /api/v1/disasters/admin/:id
POST /api/v1/disasters/admin/:id/decision
POST /api/v1/disasters/admin/pipeline/run
GET  /api/v1/disasters/admin/:id/dispatches
```

Decision body:

```json
{ "decision": "APPROVE" }
```

Allowed values: `APPROVE`, `HOLD`, `RESTORE`.

Guards: `SessionAuthGuard` + `RolesGuard` (requires `ADMIN`) + `CsrfGuard` for `POST`.

Manual run returns `202 Accepted` and the created BullMQ job id; it does not block on the pipeline.

## 9. Admin Decision Flow

1. Pipeline persists a new disaster and enqueues an admin alert to `SEED_ADMIN_EMAIL`.
2. Admin alert email contains severity, title, location, summary, verification confidence, sources, and a link to the admin dashboard (`FRONTEND_URLS` first origin + `/admin`).
3. Admin reviews in the dashboard and calls the decision endpoint.
4. `APPROVE`:
   - Guard against double-send: only transition from `PENDING_REVIEW`/`HELD`.
   - Load confirmed, active subscribers.
   - For each, create a `DisasterAlertEmail` row (`CITIZEN_ALERT`) and enqueue a mail job with an idempotent `jobId`.
5. `HOLD`: set `HELD`, no citizen mail.
6. `RESTORE`: move `HELD` back to `PENDING_REVIEW`.

Approval is transactional at the status level; mail is best-effort through the queue with retries.

## 10. Deduplication

A stable `fingerprint` prevents the same event being stored twice across runs:

```text
sha256(
  country | type | lower(location) | eventDate(YYYY-MM-DD or "unknown") | lower(normalized title)
)
```

Stored as a unique column. On insert conflict, the pipeline skips the event and does not re-alert the admin.

## 11. Configuration

Add to `.env` and `.env.example`:

```env
GROQ_API_KEY=
GROQ_SEARCH_MODEL=qwen/qwen3.8-27b
GROQ_VERIFY_MODEL=openai/gpt-oss-20b
TAVILY_API_KEY=
MAX_AGE_DAYS=3

DISASTER_COUNTRIES=Nepal,India,China
DISASTER_CRON=0 */6 * * *
DISASTER_PIPELINE_ENABLED=true

NLI_MODEL=typeform/distilbert-base-uncased-mnli
NLI_DEVICE=cpu

MAIL_PROVIDER=resend
MAIL_FROM_EMAIL=alerts@example.com
MAIL_FROM_NAME=Disaster Watch
RESEND_API_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_SECURE=false

QUEUE_MAIL_ATTEMPTS=5
QUEUE_MAIL_BACKOFF_MS=5000
QUEUE_PIPELINE_ATTEMPTS=2
QUEUE_PIPELINE_BACKOFF_MS=10000
```

The admin alert recipient is `SEED_ADMIN_EMAIL`. Do not add a separate admin-recipient variable.

`DISASTER_PIPELINE_ENABLED=false` disables the repeatable cron registration but keeps the manual trigger available.

## 12. Dependencies

```bash
npm install @langchain/core @langchain/groq @langchain/tavily zod
npm install @nestjs/bullmq bullmq
npm install resend nodemailer
npm install @huggingface/transformers
npm install -D @types/nodemailer
```

Notes:

- `@huggingface/transformers` (Transformers.js) runs the NLI model locally. The first run downloads model weights (~250MB); cache them in a persistent volume.
- `@nestjs/bullmq` requires BullMQ connections to set `maxRetriesPerRequest: null`.

## 13. Security

- Admin routes require a valid session and `ADMIN` role.
- State-changing admin routes require the CSRF header.
- Public subscribe endpoint is rate limited and returns neutral responses to avoid email enumeration.
- Confirmation and unsubscribe tokens are random (32 bytes, base64url), stored hashed or unique, and never logged.
- Emails include an unsubscribe link; unsubscribe is idempotent.
- No API keys, tokens or full email bodies are logged.
- Citizen alert sending is idempotent via `jobId` + unique DB constraint to prevent duplicate sends.

## 14. Implementation Order

1. `queue` module + BullMQ root config + env variables.
2. Prisma models, enums and migration.
3. `mail` provider abstraction, templates, mail processor.
4. `subscriber` module (double opt-in + unsubscribe).
5. `disaster` clients (Groq, Tavily, USGS) and zod schemas.
6. `disaster` agents (search, verify, classify).
7. `disaster` pipeline service + processor + cron registration.
8. `disaster` service, public controller, admin controller, `RolesGuard`.
9. Wire modules in `AppModule`, add Swagger annotations.
10. Update `.env` and `.env.example`.
11. Tests, then `npm run lint`, `npm run test`, `npm run build`.

## 15. Testing Plan

Unit tests:

- Search agent: filters non-natural events, drops stale events, merges duplicate sources, attaches USGS source.
- Verify agent: layer-1 gating, borderline extra search, confidence threshold behavior.
- Classify agent: deterministic floor overrides NLI, label mapping.
- Pipeline: dedupe by fingerprint, only new events enqueue admin alerts.
- Decision flow: `APPROVE` enqueues one job per confirmed subscriber; `HOLD` enqueues none; double approval is a no-op.
- Subscriber: confirm token activates, unsubscribe deactivates, neutral responses.
- Mail: provider factory selects Resend/Nodemailer; processor retries and records status.

Integration / e2e:

- Subscribe → confirm → approve a seeded disaster → citizen mail job processed.
- Manual pipeline trigger returns `202`.
- Public feed returns only `APPROVED` disasters.
- Admin routes reject unauthenticated and non-admin requests.

Verification commands:

```bash
npm run lint
npm run test
npm run build
```

## 16. Out of Scope

- React pages for admin and citizen.
- Editing/retracting already-sent alerts.
- SMS or push channels.
- Per-user alert preferences beyond subscribe/unsubscribe.
- Historical backfill beyond `MAX_AGE_DAYS`.
- Translation of alerts.
