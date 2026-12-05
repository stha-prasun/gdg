# Database and Data Model

The Prisma schema lives at [`Backend/src/module/prisma/schema.prisma`](../Backend/src/module/prisma/schema.prisma). PostgreSQL is the source of truth for disasters, subscribers, admin users, and mail dispatch logs.

## Commands

Run these from `Backend/`:

```bash
npm run prisma:generate   # regenerate the client
npm run prisma:migrate    # create/apply a dev migration
npm run prisma:seed       # upsert the admin user
npm run prisma:studio     # browse data
```

Production applies committed migrations with:

```bash
npx prisma migrate deploy
```

Related paths:

| Path | Purpose |
| ---- | ------- |
| `Backend/prisma/migrations/` | Committed migrations |
| `Backend/prisma/seed.ts` | Admin seed |
| `Backend/prisma.config.ts` | Prisma configuration |
| `Backend/src/module/prisma/generated/` | Generated client (gitignored) |

The generated client is produced on install (`postinstall`) and before build (`prebuild`).

## Enums

| Enum | Values |
| ---- | ------ |
| `UserRole` | `ADMIN` |
| `DisasterType` | `earthquake`, `flood`, `cyclone`, `storm`, `landslide`, `wildfire`, `heatwave`, `cold_wave`, `drought`, `avalanche`, `glacial_lake_outburst`, `tsunami`, `volcanic_eruption`, `lightning`, `other_natural` |
| `DisasterCountry` | `NEPAL`, `INDIA`, `CHINA` |
| `UrgencyLevel` | `MODERATE`, `HIGH`, `CRITICAL` |
| `DisasterStatus` | `PENDING_REVIEW`, `APPROVED`, `HELD` |
| `MailKind` | `ADMIN_ALERT`, `CITIZEN_ALERT`, `SUBSCRIBE_CONFIRM` |
| `MailStatus` | `QUEUED`, `SENT`, `FAILED` |

The public API exposes human-readable country names (`Nepal`, `India`, `China`) and lower-case disaster types; the database stores the enum forms above.

## `User` → `users`

Admin users only.

| Column | Notes |
| ------ | ----- |
| `id` | UUID primary key |
| `email` | Unique |
| `passwordHash` | bcrypt hash (`password_hash`) |
| `role` | `UserRole`, default `ADMIN` |
| `createdAt`, `updatedAt` | Timestamps |

There is no public registration. The seed script creates the admin.

## `Disaster` → `disasters`

Verified disaster records.

| Column | Notes |
| ------ | ----- |
| `id` | UUID primary key |
| `title`, `location`, `summary` | Text |
| `type` | `DisasterType` |
| `country` | `DisasterCountry` |
| `eventDate` | Nullable date (`event_date`) |
| `sources`, `verification`, `urgency` | JSON payloads from the agents |
| `urgencyLevel` | `UrgencyLevel` |
| `status` | `DisasterStatus`, default `PENDING_REVIEW` |
| `fingerprint` | Unique SHA-256 dedupe key |
| `decidedAt`, `decidedByUserId` | Admin decision metadata |
| `createdAt`, `updatedAt` | Timestamps |

Indexes:

- `(status, urgencyLevel)` — review queue queries
- `(country, eventDate)` — feed filters

Relations: one disaster has many `DisasterAlertEmail` rows (cascade delete).

## `DisasterSubscriber` → `disaster_subscribers`

Citizen email subscribers, separate from admin users.

| Column | Notes |
| ------ | ----- |
| `id` | UUID primary key |
| `email` | Unique |
| `isActive` | `false` until confirmed |
| `confirmToken` | Unique, cleared after confirmation |
| `confirmedAt` | Set on confirmation |
| `unsubscribeToken` | Unique, generated once and reused |
| `createdAt`, `updatedAt` | Timestamps |

Relations: one subscriber has many `DisasterAlertEmail` rows (`onDelete: SetNull`).

## `DisasterAlertEmail` → `disaster_alert_emails`

Mail dispatch log and idempotency guard.

| Column | Notes |
| ------ | ----- |
| `id` | UUID primary key |
| `disasterId` | FK to `disasters` |
| `subscriberId` | Nullable FK to `disaster_subscribers` |
| `recipientEmail` | Recipient address (`recipient_email`) |
| `kind` | `MailKind` |
| `provider` | Provider name used |
| `status` | `MailStatus`, default `QUEUED` |
| `attempts` | Retry counter |
| `messageId`, `lastError`, `sentAt` | Provider result and error detail |
| `createdAt`, `updatedAt` | Timestamps |

Constraints and indexes:

- Unique `(disasterId, recipientEmail, kind)` — final duplicate guard
- Index on `status`
- Index on `disasterId`

## Entity relationships

```text
User (admin)                 DisasterSubscriber
   |                              |
   | decidedByUserId (loose)      | subscriberId
   v                              v
Disaster 1 ----< DisasterAlertEmail >---- (optional)
```

`decidedByUserId` records the admin decision but is not a Prisma relation. `DisasterAlertEmail` is the join between a disaster and, optionally, a subscriber.

## Retention and safety

- Deleting a disaster cascades its alert email rows.
- Deleting a subscriber nulls `subscriberId` on its rows but preserves the dispatch history.
- Deduplication is enforced in the database, so retries cannot send the same alert twice.
