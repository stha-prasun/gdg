# Subscriber Implementation Plan

Citizens subscribe by email to receive disaster alerts. Subscribers are stored in `DisasterSubscriber`, completely separate from the auth `User` model.

## 1. Scope

- Public double opt-in subscription.
- Confirmation email.
- Unsubscribe link.
- List of confirmed active subscribers for the citizen alert fan-out.

No relation to `User`. No login for citizens.

## 2. Target File Structure

```text
Backend/src/module/subscriber/api/
  subscriber.module.ts
  subscriber.controller.ts
  subscriber.service.ts
  constants/subscriber.constants.ts
  dto/subscribe.dto.ts
  entities/subscriber.entity.ts
  interface/subscriber-repository.interface.ts
  repository/prisma-subscriber.repository.ts
docs/subscriber-implementation-plan.md
```

## 3. Flow

### Subscribe

```text
POST /api/v1/subscribers { email }
  -> normalize email (lowercase, trim)
  -> if confirmed active: return neutral 202 (no duplicate)
  -> if pending: rotate confirm token, resend confirmation
  -> if new: create inactive subscriber with confirmToken + unsubscribeToken
  -> enqueue SUBSCRIBE_CONFIRM mail job
  -> return neutral 202
```

The response is always neutral to avoid revealing whether an email is already registered.

### Confirm

```text
GET /api/v1/subscribers/confirm?token=...
  -> look up by confirmToken
  -> if found: set isActive = true, confirmedAt = now, clear confirmToken
  -> return a small HTML confirmation page or JSON
```

### Unsubscribe

```text
GET /api/v1/subscribers/unsubscribe?token=...
  -> look up by unsubscribeToken
  -> set isActive = false (idempotent)
  -> return a small HTML page or JSON
```

Unsubscribe works even for pending subscribers.

## 4. API Contract

```http
POST /api/v1/subscribers
Content-Type: application/json

{ "email": "citizen@example.com" }
```

```http
HTTP/1.1 202 Accepted
{ "message": "If the address is valid, a confirmation email has been sent." }
```

```http
GET /api/v1/subscribers/confirm?token=<confirmToken>
GET /api/v1/subscribers/unsubscribe?token=<unsubscribeToken>
```

Validation:

- `email` must be a valid email (class-validator `@IsEmail`).
- Normalize with the existing `NormalizeEmail()` decorator.
- Maximum length guard (e.g. 320 chars).

## 5. Tokens

- `confirmToken`: `randomBytes(32).toString('base64url')`.
- `unsubscribeToken`: `randomBytes(32).toString('base64url')`, generated once at creation.
- Store raw unique tokens in the database (needed for lookup links). Never log them.
- Confirmation link = `${frontendUrl}/subscribe/confirm?token=...` or a backend URL that redirects. Decide at implementation time; keep it configurable via `FRONTEND_URLS`.

## 6. Repository Interface

```ts
export interface SubscriberRepository {
  findByEmail(email: string): Promise<SubscriberEntity | null>;
  create(subscriber: SubscriberEntity): Promise<SubscriberEntity>;
  update(subscriber: SubscriberEntity): Promise<SubscriberEntity>;
  confirmByToken(token: string): Promise<SubscriberEntity | null>;
  unsubscribeByToken(token: string): Promise<SubscriberEntity | null>;
  findConfirmedActive(): Promise<SubscriberEntity[]>;
}
```

## 7. Entity

```ts
export class SubscriberEntity {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly isActive: boolean,
    public readonly confirmToken: string | null,
    public readonly confirmedAt: Date | null,
    public readonly unsubscribeToken: string,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
  ) {}

  toPublic() {
    return { id: this.id, email: this.email, isActive: this.isActive };
  }
}
```

## 8. Service Responsibilities

- Normalize and validate email.
- Implement neutral subscribe responses.
- Rotate pending confirmation tokens on repeat subscribe.
- Generate tokens.
- Persist through `SUBSCRIBER_REPOSITORY`.
- Enqueue `SUBSCRIBE_CONFIRM` mail jobs through `MailService` (which enqueues on the mail queue).
- Confirm and unsubscribe.

## 9. Module Wiring

```ts
@Module({
  controllers: [SubscriberController],
  providers: [
    SubscriberService,
    { provide: SUBSCRIBER_REPOSITORY, useClass: PrismaSubscriberRepository },
  ],
  exports: [SUBSCRIBER_REPOSITORY],
})
export class SubscriberModule {}
```

`DisasterModule` imports `SubscriberModule` (or injects `SUBSCRIBER_REPOSITORY`) to fan out citizen alerts.

## 10. Security

- Rate limit `POST /subscribers` (use the existing throttler with a dedicated bucket).
- Neutral responses prevent email enumeration.
- Tokens are random and unguessable.
- Unsubscribe is idempotent and safe to click multiple times.
- Confirmation links expire optionally (e.g. 7 days) by clearing stale pending rows; optional for v1.
- Do not log email addresses at info level; use debug only and redact if needed.

## 11. Testing

- New email creates an inactive subscriber and enqueues one confirm mail.
- Repeat subscribe for a confirmed email returns neutral and sends nothing.
- Repeat subscribe for a pending email rotates the token and re-sends.
- Confirm activates the subscriber and clears the token.
- Unsubscribe deactivates and is idempotent.
- `findConfirmedActive` returns only active confirmed rows.
- Invalid email returns `400`.
