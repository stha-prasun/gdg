# Deployment

This document covers building and running each application in production. It is not a hosting-provider guide; the steps are generic.

## Backend

### Build

```bash
cd Backend
npm ci
npm run build
```

The compile output is `dist/src/main.js`.

### Run

```bash
node dist/src/main.js
```

> `npm run start:prod` currently points to `node dist/main`, but the build output is `dist/src/main.js`. Use the direct command above until the script is corrected.

### Database

Apply committed migrations (do not run `migrate dev` in production):

```bash
cd Backend
npx prisma migrate deploy
```

Seed the admin user once:

```bash
npm run prisma:seed
```

### Production checklist

- Set `DATABASE_URL` and `REDIS_URL`.
- Run `npx prisma migrate deploy`.
- Seed the admin user once.
- Set `FRONTEND_URLS` to the real frontend origin(s).
- Set `SESSION_COOKIE_SECURE=true` behind HTTPS.
- Set a strong `SEED_ADMIN_PASSWORD`.
- Configure Groq and Tavily keys.
- Configure Resend or SMTP.
- Disable or protect Swagger with `SWAGGER_ENABLED=false`.
- Ensure the reverse proxy does not buffer SSE and has a long read timeout.
- Rebuild the RAG index if the source PDF changes.
- Pre-warm the NLI and embedding models, or allow time for first-run downloads.

## Frontend

```bash
cd Frontend
npm ci
npm run build
npm run preview
```

The build output is static (`Frontend/dist/`) and can be served by any static host or reverse proxy.

Set `VITE_API_URL` at build time to the public API base, for example `https://api.example.com/api/v1`.

Because admin auth uses cookies and CSRF headers, the frontend and API must be served over HTTPS and the API CORS allow-list (`FRONTEND_URLS`) must include the frontend origin.

## Android app

The app is a standalone APK/AAB. There is no server component specific to mobile.

### Build a debug APK

```bash
cd Mobile
./gradlew assembleDebug
```

On Windows PowerShell use `.\gradlew.bat`.

### Point at production

```bash
./gradlew assembleRelease \
  -Pdisasterwatch.apiBaseUrl=https://api.example.com/api/v1
```

Use a public HTTPS host so the Android 16+ local-network permission prompt is not triggered.

### Signing and release

- Configure a release keystore in Gradle or Android Studio.
- Build an Android App Bundle (`bundleRelease`) for Play Store distribution.
- Keep `usesCleartextTraffic` for development only; production should use HTTPS.
- Keep the API base URL out of source; pass it via the Gradle property.

## Infrastructure

Local infrastructure is defined in `docker/docker-compose.yml`:

| Service | Image | Host port |
| ------- | ----- | --------- |
| PostgreSQL | `postgres:17-alpine` | `5433` |
| Redis | `redis:7-alpine` | `6380` |

For production, run managed or hardened PostgreSQL and Redis, set strong credentials, enable persistence/backups for PostgreSQL, and do not expose the ports publicly.

## Reverse proxy notes

- Allow long-lived connections for `GET /api/v1/disasters/admin/stream`.
- Disable response buffering for the SSE route.
- Forward the `Last-Event-ID` header.
- Terminate TLS at the proxy or load balancer and set `SESSION_COOKIE_SECURE=true`.

## Operations

- Health/metrics/tracing endpoints are not implemented yet.
- Monitor the mail dispatch log (`disaster_alert_emails`) for `FAILED` rows and `lastError`.
- Watch the pipeline schedule and Groq/Tavily usage.
- Back up PostgreSQL regularly; Redis holds sessions, rate limits, and dedupe state, which can be rebuilt.
