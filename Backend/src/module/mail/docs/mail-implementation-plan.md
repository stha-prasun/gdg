# Mail Implementation Plan

Mail is used for three purposes:

1. Inform the admin that a new verified disaster is awaiting review (`SEED_ADMIN_EMAIL`).
2. Confirm a citizen subscription.
3. Send citizen alerts after admin approval.

Mail is sent through BullMQ with retries and exponential backoff. The transport is pluggable: Resend (default) or Nodemailer, selected by env.

## 1. Target File Structure

```text
Backend/src/module/mail/api/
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
```

## 2. Provider Abstraction

`providers/mail-provider.interface.ts`:

```ts
export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSendResult {
  messageId: string;
}

export interface MailProvider {
  readonly name: string;
  send(message: MailMessage): Promise<MailSendResult>;
}
```

### Resend provider (default)

- Uses the `resend` package.
- Requires `RESEND_API_KEY`.
- Sends with `from` built from `MAIL_FROM_NAME <MAIL_FROM_EMAIL>`.
- Returns the Resend message id.
- Throws on API errors so BullMQ retries.

### Nodemailer provider

- Uses `nodemailer`.
- Requires `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`.
- Creates a transporter once at module init.
- Returns `info.messageId`.
- Throws on transport errors.

### Factory

`providers/mail-provider.factory.ts` selects the provider from `MAIL_PROVIDER`:

```text
resend      -> ResendProvider (default)
nodemailer  -> NodemailerProvider
unknown     -> throw at startup
```

The selected provider is bound to the `MAIL_PROVIDER` injection token in `MailModule`.

## 3. Configuration

```env
MAIL_PROVIDER=resend
MAIL_FROM_EMAIL=alerts@example.com
MAIL_FROM_NAME=Disaster Watch

RESEND_API_KEY=

SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_SECURE=false
```

- `MAIL_PROVIDER` defaults to `resend`.
- Validate required variables for the selected provider at startup and fail fast with a clear error.
- The admin alert recipient is `SEED_ADMIN_EMAIL`, not a mail-specific variable.

## 4. Mail Service

`mail.service.ts` is the only entry point used by other modules.

Methods:

```ts
sendAdminAlert(disaster: DisasterEntity): Promise<void>;      // enqueue
sendCitizenAlert(disaster, subscriber): Promise<void>;         // enqueue
sendSubscribeConfirm(subscriber): Promise<void>;               // enqueue
```

Each method:

1. Builds the email with the matching template.
2. Creates a `DisasterAlertEmail` row with `status: QUEUED` when a disaster is involved.
3. Enqueues a BullMQ job with:
   - `attempts: QUEUE_MAIL_ATTEMPTS`
   - `backoff: { type: 'exponential', delay: QUEUE_MAIL_BACKOFF_MS }`
   - `jobId` for idempotency.

Subscription confirmation mail has no disaster relation; either skip the `DisasterAlertEmail` row or store it with `kind: SUBSCRIBE_CONFIRM` only if a disaster id is required. Recommended: do not create a `DisasterAlertEmail` row for confirmation mail; log it separately if needed.

## 5. Templates

Templates are plain HTML/text builder functions for now. They will be ported to React later.

### Admin alert

Subject: `[<Urgency>] <title> — awaiting review`

Body includes:

- Urgency level and color accent.
- Title, type, location, country, event date.
- Summary.
- Verification confidence and reasoning.
- Sources (domain + title).
- Link to the admin dashboard (`FRONTEND_URLS` first origin + `/admin`).

This is informational only. The admin approves or holds from the dashboard.

### Citizen alert

Subject: `[<Urgency>] <title>`

Body matches `citizen.html` email preview:

- Urgency color bar.
- Title.
- `<Urgency> urgency. <location>, <country>. <date>.`
- Summary.
- "Reported by <domains>."
- Unsubscribe link using the subscriber `unsubscribeToken`.

### Subscribe confirmation

Subject: `Confirm your disaster alerts subscription`

Body includes a confirmation link with `confirmToken` and an unsubscribe link.

## 6. Mail Processor

`processors/mail.processor.ts`:

```ts
@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  async process(job: Job<MailJobData>): Promise<void> {
    // select provider, send, update DisasterAlertEmail status
  }
}
```

Job data:

```ts
interface MailJobData {
  kind: 'ADMIN_ALERT' | 'CITIZEN_ALERT' | 'SUBSCRIBE_CONFIRM';
  to: string;
  subject: string;
  html: string;
  text: string;
  disasterId?: string;
  subscriberId?: string;
}
```

Processing:

1. Send via `MAIL_PROVIDER`.
2. On success: update log row to `SENT`, store `messageId`, `sentAt`, increment `attempts`.
3. On failure: update log row to `FAILED`, store `lastError`, increment `attempts`, rethrow so BullMQ retries.
4. On final failure (job exhausted): keep `FAILED` with the last error; log without secrets.

## 7. Retry and Backoff

- Mail queue: `attempts = QUEUE_MAIL_ATTEMPTS` (default 5).
- Backoff: exponential, base `QUEUE_MAIL_BACKOFF_MS` (default 5000).
- Pipeline queue: `attempts = QUEUE_PIPELINE_ATTEMPTS` (default 2), backoff base `QUEUE_PIPELINE_BACKOFF_MS` (default 10000).
- Keep completed jobs with `removeOnComplete: { age: 86400 }` and failed jobs with `removeOnFail: { age: 604800 }` for inspection.

## 8. Idempotency

- `jobId` format:
  - admin alert: `admin:<disasterId>`
  - citizen alert: `citizen:<disasterId>:<subscriberId>`
  - subscribe confirm: `confirm:<subscriberId>:<confirmTokenPrefix>`
- Citizen alerts use a Redis-backed Bloom filter as a fast negative check before the alert log lookup.
- The DB unique constraint `(disasterId, recipientEmail, kind)` is the final guard against duplicate sends.
- Bloom filter settings: `BLOOM_FILTER_BITS`, `BLOOM_FILTER_HASHES`, `BLOOM_FILTER_TTL_SECONDS`.
- If a duplicate job is added with the same `jobId`, BullMQ ignores it.

## 9. Module Wiring

```ts
@Module({
  imports: [BullModule.registerQueue({ name: MAIL_QUEUE })],
  providers: [
    MailService,
    MailProcessor,
    ResendProvider,
    NodemailerProvider,
    {
      provide: MAIL_PROVIDER,
      useFactory: mailProviderFactory,
      inject: [ResendProvider, NodemailerProvider],
    },
  ],
  exports: [MailService],
})
export class MailModule {}
```

## 10. Security

- Never log API keys, SMTP credentials or full message bodies.
- Escape dynamic values inserted into HTML templates to avoid injection.
- Validate recipient email format before sending.
- Use a verified sender domain in Resend; keep `MAIL_FROM_EMAIL` configurable.
- Do not include sensitive tokens in logs.

## 11. Testing

- Factory selects the correct provider from env and throws on unknown values.
- Processor sends through a mocked provider and updates the log row.
- Failure path rethrows for retry and records `lastError`.
- Templates escape user/source content.
- Admin alert goes to `SEED_ADMIN_EMAIL`.
- Citizen alert includes the unsubscribe link.
- Idempotent `jobId` prevents duplicate sends.
