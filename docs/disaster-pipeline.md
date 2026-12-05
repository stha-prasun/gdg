# Disaster Pipeline and RAG

The discovery pipeline lives in [`Backend/src/module/disaster/api/pipeline/`](../Backend/src/module/disaster/api/pipeline/). RAG safety advice lives in [`Backend/src/module/rag/`](../Backend/src/module/rag/).

## Triggers

- **Scheduled** — BullMQ cron, `DISASTER_CRON`, default `0 */6 * * *` (every six hours).
- **Manual** — the admin dashboard or `POST /api/v1/disasters/admin/pipeline/run`.
- The manual trigger works even when the cron is disabled with `DISASTER_PIPELINE_ENABLED=false`.

## Flow

1. `SearchDisasterAgent` queries Tavily news and USGS earthquakes for the configured countries.
2. Candidate events are extracted with the Groq search model.
3. Recent-event rules and trusted-domain filters are applied.
4. `VerifyDisasterAgent` cross-checks each candidate with the Groq verify model and deterministic rules.
5. `ClassifyUrgencyAgent` assigns urgency using a zero-shot NLI model plus deterministic overrides.
6. Events are sorted by urgency.
7. A SHA-256 fingerprint is computed from country, type, location, event date, and normalized title.
8. New events are inserted with status `PENDING_REVIEW`.
9. Duplicate fingerprints are skipped.
10. An admin alert email is queued for each new event.

## Defaults and thresholds

| Setting | Default |
| ------- | ------- |
| Countries | `Nepal`, `India`, `China` |
| Maximum event age | `3` days |
| Minimum distinct source domains | `2` |
| Verification confidence threshold | `0.7` |
| Borderline threshold | `0.5` |
| Search model | `qwen/qwen3.8-27b` |
| Verify model | `openai/gpt-oss-20b` |
| NLI model | `typeform/distilbert-base-uncased-mnli` |

Relevant env vars: `DISASTER_COUNTRIES`, `MAX_AGE_DAYS`, `DISASTER_CRON`, `DISASTER_PIPELINE_ENABLED`, `GROQ_SEARCH_MODEL`, `GROQ_VERIFY_MODEL`, `NLI_MODEL`, `NLI_DEVICE`.

## Status transitions

| Decision | Allowed from | Result |
| -------- | ------------ | ------ |
| `APPROVE` | `PENDING_REVIEW`, `HELD` | `APPROVED`, citizen alerts queued |
| `HOLD` | `PENDING_REVIEW` | `HELD` |
| `RESTORE` | `HELD` | `PENDING_REVIEW` |

Approval generates safety advice once, then fans out citizen alerts to all confirmed active subscribers.

## Deduplication

### Event fingerprints

- SHA-256 of country, type, location, event date, and normalized title.
- `fingerprint` is unique in the database, so the same event cannot be inserted twice.
- Duplicate fingerprints are skipped during the pipeline run.

### Mail idempotency

- Job IDs:
  - Admin: `admin:<disasterId>`
  - Citizen: `citizen:<disasterId>:<subscriberId>`
  - Confirmation: `confirm:<subscriberId>:<tokenPrefix>`
- The database unique constraint `(disasterId, recipientEmail, kind)` is the final duplicate guard.
- Citizen alerts also use a Redis-backed Bloom filter as a fast negative check.

Bloom filter defaults:

| Variable | Default |
| -------- | ------- |
| `BLOOM_FILTER_BITS` | `4194304` |
| `BLOOM_FILTER_HASHES` | `7` |
| `BLOOM_FILTER_TTL_SECONDS` | `2592000` (30 days) |

The Bloom filter is an optimization, not the source of truth. False positives fall through to the database check, so legitimate mail is not suppressed. If Redis is unavailable, the filter fails open and the database still prevents duplicates. Admin alerts use the database path only; confirmation emails have no disaster dispatch log.

## Mail dispatch

Mail is implemented in [`Backend/src/module/mail/`](../Backend/src/module/mail/).

Three mail types:

1. Admin alert when a new disaster is inserted.
2. Citizen alert after an admin approves a disaster.
3. Subscription confirmation after a citizen subscribes.

Providers are selected with `MAIL_PROVIDER`: `resend` (default) or `nodemailer`.

Queue behavior:

- Mail queue name: `disaster-mail`
- Job name: `send`
- Attempts: `QUEUE_MAIL_ATTEMPTS`, default `5`
- Backoff: exponential, base `QUEUE_MAIL_BACKOFF_MS`, default `5000`
- Completed jobs kept 1 day; failed jobs 7 days

The admin alert goes to `SEED_ADMIN_EMAIL`, falling back to `RESEND_TO_EMAIL`. If neither is set, the alert is skipped.

Dispatch log: `GET /api/v1/disasters/admin/:id/dispatches` returns recipient, kind, status, attempts, provider message ID, last error, and timestamps.

## RAG safety advice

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

Rebuild:

```bash
cd Backend
npm run rag:index
```

The first run may download the embedding model. The first pipeline run may also download the NLI model.

RAG env vars: `RAG_ENABLED`, `RAG_EMBEDDING_MODEL`, `RAG_DEVICE`, `RAG_TOP_K`, `GROQ_RAG_MODEL`.

## Queues and scheduling

BullMQ configuration is in [`Backend/src/module/queue/`](../Backend/src/module/queue/).

| Queue | Job | Producer | Consumer |
| ----- | --- | -------- | -------- |
| `disaster-pipeline` | `run` | Scheduler or admin trigger | `DisasterPipelineProcessor` |
| `disaster-mail` | `send` | `MailService` | `MailProcessor` |

Scheduling details:

- Scheduler ID: `disaster-pipeline-cron`
- Default cron: `0 */6 * * *`
- Disabled with `DISASTER_PIPELINE_ENABLED=false`
- Manual trigger still works when disabled

Retries:

- Mail: `QUEUE_MAIL_ATTEMPTS` (default 5), exponential backoff from `QUEUE_MAIL_BACKOFF_MS`
- Pipeline: `QUEUE_PIPELINE_ATTEMPTS` (default 2), exponential backoff from `QUEUE_PIPELINE_BACKOFF_MS`

BullMQ uses its own Redis connection and does not reuse the shared `RedisService` client.
