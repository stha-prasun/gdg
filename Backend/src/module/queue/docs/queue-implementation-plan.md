# Queue Implementation Plan

BullMQ provides background processing for the disaster pipeline and for mail delivery, with retries and exponential backoff.

## 1. Target File Structure

```text
Backend/src/module/queue/
  queue.module.ts
  queue.constants.ts
  docs/queue-implementation-plan.md
```

Processors live with their feature modules:

- `src/module/disaster/api/pipeline/disaster-pipeline.processor.ts`
- `src/module/mail/api/processors/mail.processor.ts`

## 2. Constants

`queue.constants.ts`:

```ts
export const DISASTER_PIPELINE_QUEUE = 'disaster-pipeline';
export const MAIL_QUEUE = 'disaster-mail';

export const DISASTER_PIPELINE_JOB = 'run';
export const MAIL_JOB = 'send';

export const MAIL_PROVIDER_TOKEN = Symbol('MAIL_PROVIDER');
```

## 3. Root Configuration

`queue.module.ts` is `@Global()` and configures the BullMQ connection once.

```ts
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => {
        const url = new URL(process.env.REDIS_URL ?? '');
        return {
          connection: {
            host: url.hostname,
            port: Number(url.port || 6379),
            username: url.username || undefined,
            password: url.password || undefined,
            db: url.pathname ? Number(url.pathname.slice(1) || 0) : 0,
            maxRetriesPerRequest: null,
          },
        };
      },
    }),
  ],
})
export class QueueModule {}
```

Important:

- BullMQ requires `maxRetriesPerRequest: null` on the connection.
- Parse `REDIS_URL` because the repo uses a URL string; do not pass the raw URL as an ioredis option.
- Do not reuse `RedisService`'s client for BullMQ workers; BullMQ needs its own connection.

Feature modules register their own queues:

```ts
BullModule.registerQueue({ name: DISASTER_PIPELINE_QUEUE })
BullModule.registerQueue({ name: MAIL_QUEUE })
```

## 4. Queues

### Disaster pipeline queue

- Name: `disaster-pipeline`.
- Job: `run` with empty payload.
- Trigger 1: repeatable cron job registered on module init.
- Trigger 2: admin manual trigger endpoint.

Repeatable registration:

```ts
await queue.add(
  DISASTER_PIPELINE_JOB,
  {},
  {
    repeat: { pattern: process.env.DISASTER_CRON ?? '0 */6 * * *' },
    jobId: 'disaster-pipeline-cron',
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 604800 },
  },
);
```

Guard with `DISASTER_PIPELINE_ENABLED !== 'false'`. The manual trigger still works when the cron is disabled.

### Mail queue

- Name: `disaster-mail`.
- Job: `send` with `MailJobData`.
- Enqueued by `MailService` only.
- Concurrency should be modest (e.g. 5–10) to respect provider rate limits.

## 5. Processors

### Pipeline processor

```ts
@Processor(DISASTER_PIPELINE_QUEUE)
export class DisasterPipelineProcessor extends WorkerHost {
  async process(): Promise<void> {
    await this.pipeline.run();
  }
}
```

Throwing on failure lets BullMQ retry.

### Mail processor

```ts
@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  async process(job: Job<MailJobData>): Promise<void> {
    // send + update DisasterAlertEmail status
  }
}
```

## 6. Retry and Backoff

Mail jobs:

```ts
{
  attempts: Number(process.env.QUEUE_MAIL_ATTEMPTS ?? 5),
  backoff: {
    type: 'exponential',
    delay: Number(process.env.QUEUE_MAIL_BACKOFF_MS ?? 5000),
  },
}
```

Pipeline jobs:

```ts
{
  attempts: Number(process.env.QUEUE_PIPELINE_ATTEMPTS ?? 2),
  backoff: {
    type: 'exponential',
    delay: Number(process.env.QUEUE_PIPELINE_BACKOFF_MS ?? 10000),
  },
}
```

Exponential backoff means delays grow with each attempt (e.g. 5s, 10s, 20s, ...).

## 7. Idempotency

- Pipeline cron job uses a fixed `jobId` (`disaster-pipeline-cron`) so repeat registration does not create duplicates.
- Mail jobs use deterministic `jobId`s:
  - `admin:<disasterId>`
  - `citizen:<disasterId>:<subscriberId>`
  - `confirm:<subscriberId>:<confirmTokenPrefix>`
- Database unique constraints are the final guard against duplicate sends.

## 8. Configuration

```env
REDIS_URL=redis://localhost:6380

DISASTER_CRON=0 */6 * * *
DISASTER_PIPELINE_ENABLED=true

QUEUE_MAIL_ATTEMPTS=5
QUEUE_MAIL_BACKOFF_MS=5000
QUEUE_PIPELINE_ATTEMPTS=2
QUEUE_PIPELINE_BACKOFF_MS=10000
```

## 9. Operational Notes

- The pipeline runs inside a worker, so the HTTP process stays responsive.
- The NLI model is loaded lazily inside the worker; the first pipeline run is slower due to model download.
- Use a persistent cache directory for the Transformers.js model to avoid re-downloading.
- Job retention (`removeOnComplete`/`removeOnFail`) keeps Redis bounded while preserving recent failures for inspection.
- For multiple app instances, BullMQ distributes jobs across workers automatically.

## 10. Module Wiring

`AppModule`:

```ts
imports: [
  // ...
  QueueModule,
  SubscriberModule,
  MailModule,
  DisasterModule,
]
```

- `QueueModule` is global and provides the BullMQ root connection.
- `MailModule` registers the mail queue and mail processor.
- `DisasterModule` registers the pipeline queue and pipeline processor.

## 11. Testing

- Root config parses `REDIS_URL` correctly (host, port, password, db).
- Cron registration respects `DISASTER_PIPELINE_ENABLED`.
- Manual trigger enqueues exactly one pipeline job.
- Mail jobs use the configured attempts and backoff.
- Duplicate `jobId`s do not create duplicate jobs.
- Processor failures increment attempts and eventually mark the job failed.
