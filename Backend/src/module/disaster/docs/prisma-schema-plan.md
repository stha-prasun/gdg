# Prisma Schema Plan

This plan adds three models to `src/module/prisma/schema.prisma`. None of them modify or relate to the existing `User` model.

## 1. Enums

```prisma
enum DisasterType {
  earthquake
  flood
  cyclone
  storm
  landslide
  wildfire
  heatwave
  cold_wave
  drought
  avalanche
  glacial_lake_outburst
  tsunami
  volcanic_eruption
  lightning
  other_natural

  @@map("disaster_type")
}

enum DisasterCountry {
  NEPAL
  INDIA
  CHINA

  @@map("disaster_country")
}

enum UrgencyLevel {
  MODERATE
  HIGH
  CRITICAL

  @@map("urgency_level")
}

enum DisasterStatus {
  PENDING_REVIEW
  APPROVED
  HELD

  @@map("disaster_status")
}

enum MailKind {
  ADMIN_ALERT
  CITIZEN_ALERT
  SUBSCRIBE_CONFIRM

  @@map("mail_kind")
}

enum MailStatus {
  QUEUED
  SENT
  FAILED

  @@map("mail_status")
}
```

## 2. Models

### Disaster

```prisma
model Disaster {
  id              String          @id @default(uuid())
  title           String
  type            DisasterType
  country         DisasterCountry
  location        String
  eventDate       DateTime?       @map("event_date")
  summary         String
  sources         Json
  verification    Json
  urgency         Json
  urgencyLevel    UrgencyLevel    @map("urgency_level")
  status          DisasterStatus  @default(PENDING_REVIEW)
  fingerprint     String          @unique
  decidedAt       DateTime?       @map("decided_at")
  decidedByUserId String?         @map("decided_by_user_id")
  createdAt       DateTime        @default(now()) @map("created_at")
  updatedAt       DateTime        @updatedAt @map("updated_at")

  alertEmails     DisasterAlertEmail[]

  @@index([status, urgencyLevel])
  @@index([country, eventDate])
  @@map("disasters")
}
```

Notes:

- `sources`, `verification`, `urgency` are JSON to preserve the Python output shape without over-normalizing.
- `urgencyLevel` is duplicated out of the JSON for sorting and filtering.
- `fingerprint` is the dedupe key (see master plan section 10).
- `decidedByUserId` is a plain string, not a relation, to keep this module decoupled from the auth schema. It can later become a relation if desired.

### DisasterSubscriber

```prisma
model DisasterSubscriber {
  id               String   @id @default(uuid())
  email            String   @unique
  isActive         Boolean  @default(false) @map("is_active")
  confirmToken     String?  @unique @map("confirm_token")
  confirmedAt      DateTime? @map("confirmed_at")
  unsubscribeToken String   @unique @map("unsubscribe_token")
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")

  alertEmails      DisasterAlertEmail[]

  @@map("disaster_subscribers")
}
```

Notes:

- `isActive` stays `false` until the confirm token is used (double opt-in).
- `confirmToken` is cleared after confirmation.
- `unsubscribeToken` is stable and used in every citizen email.
- No relation to `User`.

### DisasterAlertEmail

```prisma
model DisasterAlertEmail {
  id             String        @id @default(uuid())
  disasterId     String        @map("disaster_id")
  subscriberId   String?       @map("subscriber_id")
  recipientEmail String        @map("recipient_email")
  kind           MailKind
  provider       String
  status         MailStatus    @default(QUEUED)
  attempts       Int           @default(0)
  messageId      String?       @map("message_id")
  lastError      String?       @map("last_error")
  sentAt         DateTime?     @map("sent_at")
  createdAt      DateTime      @default(now()) @map("created_at")
  updatedAt      DateTime      @updatedAt @map("updated_at")

  disaster       Disaster            @relation(fields: [disasterId], references: [id], onDelete: Cascade)
  subscriber     DisasterSubscriber? @relation(fields: [subscriberId], references: [id], onDelete: SetNull)

  @@unique([disasterId, recipientEmail, kind])
  @@index([status])
  @@index([disasterId])
  @@map("disaster_alert_emails")
}
```

Notes:

- `subscriberId` is nullable because admin alerts have no subscriber.
- The unique `(disasterId, recipientEmail, kind)` constraint prevents duplicate sends for the same event/recipient/kind.
- `onDelete: Cascade` removes logs when a disaster is deleted; `SetNull` preserves mail history if a subscriber is deleted.

## 3. Migration

1. Add the enums and models to `schema.prisma`.
2. Run:

```bash
npm run prisma:migrate -- --name add_disaster_monitoring
```

3. Run `npm run prisma:generate` (also runs automatically via `prebuild`/`postinstall`).

Migration name suggestion: `add_disaster_monitoring`.

## 4. Repository Mapping

`PrismaDisasterRepository` maps Prisma rows to `DisasterEntity`:

- `type`: enum value from Prisma.
- `country`: Prisma enum mapped to `Nepal | India | China`.
- `eventDate`: `Date | null`.
- `sources`, `verification`, `urgency`: typed via shared interfaces (no `any`).
- `status`: Prisma enum.

`PrismaSubscriberRepository` maps rows to `SubscriberEntity` and exposes:

- `findByEmail(email)`
- `create(subscriber)`
- `confirmByToken(token)`
- `unsubscribeByToken(token)`
- `findConfirmedActive()` — for citizen alert fan-out.

## 5. Data Integrity

- `fingerprint` unique prevents duplicate disasters.
- `(disasterId, recipientEmail, kind)` unique prevents duplicate emails.
- `email` unique prevents duplicate subscribers.
- `unsubscribeToken` and `confirmToken` unique prevent collisions.
- `onDelete` behavior keeps logs consistent.

## 6. Testing

- Migration applies cleanly on a fresh database.
- Inserting a duplicate fingerprint fails and is handled as "skip".
- Inserting a duplicate alert email fails and is handled idempotently.
- Subscriber confirm flips `isActive` and clears `confirmToken`.
