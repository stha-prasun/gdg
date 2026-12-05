# Troubleshooting

## Database

### `P1001: Can't reach database server`

PostgreSQL is not running or `DATABASE_URL` uses the wrong port.

```bash
docker compose -f docker/docker-compose.yml up -d postgres
```

The Compose file maps PostgreSQL to host port `5433`, not `5432`.

### Migrations fail on a fresh database

Make sure the database in `DATABASE_URL` exists and the Compose service is healthy:

```bash
docker compose -f docker/docker-compose.yml ps
```

Then rerun:

```bash
cd Backend
npm run prisma:migrate
```

## Redis

### Redis connection errors

```bash
docker compose -f docker/docker-compose.yml up -d redis
```

The Compose file maps Redis to host port `6380`.

### BullMQ jobs never run

- Confirm Redis is reachable at `REDIS_URL`.
- Confirm the API process that hosts the workers is running.
- Check that the queue name and Redis connection are correct in `Backend/src/module/queue/`.

## Backend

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
- The country list and `MAX_AGE_DAYS` are not too restrictive.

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

Use the direct command:

```bash
node dist/src/main.js
```

### Root `npm run lint` reports issues

Root Biome checks the legacy `reference/*.html` files and some repository formatting. Use scoped lint while working:

```bash
npm --prefix Backend run lint
npm --prefix Frontend run lint
```

## Frontend

### API requests fail with CORS errors

- `FRONTEND_URLS` must include the frontend origin exactly (scheme, host, port).
- The frontend must call the API over the same scheme and reachable host configured in `VITE_API_URL`.
- Cookies require `credentials: "include"`, which the API client already sets.

### Admin session is lost after reload

The app caches the admin session in `sessionStorage` under `dw-admin-session`. If the Redis session expired or the cookie was cleared, sign in again.

## Mobile

### App shows sample dispatches instead of live data

The app could not reach the API and fell back to bundled sample data. Check:

- The backend is running.
- The emulator uses `http://10.0.2.2:3000/api/v1`; a physical device needs the host LAN IP.
- `disasterwatch.apiBaseUrl` was set correctly at build time.
- The device and host are on the same network.
- The Android 16+ local-network permission was granted.

Retry via pull-to-refresh or the banner's Retry button.

### Release build cannot reach the API

A release build pointed at a host not recognized as local does not request the local-network permission. Use a public HTTPS host in `disasterwatch.apiBaseUrl`.

### Gradle build fails

- Use JDK 17.
- Install Android SDK API 37.
- On Windows PowerShell use `.\gradlew.bat`.
- Run `./gradlew clean assembleDebug` after changing the API base URL.

### Connected tests fail

`connectedDebugAndroidTest` needs a running emulator or a connected device. Unit tests (`testDebugUnitTest`) run on the JVM without one.

## Ports and networking

| Service | Port |
| ------- | ---- |
| API | `3000` |
| Frontend dev server | `5173` |
| PostgreSQL | `5433` |
| Redis | `6380` |
| Android emulator host alias | `10.0.2.2` |

The PostgreSQL and Redis ports differ from their defaults; use the Compose values in `DATABASE_URL` and `REDIS_URL`.
