# Getting Started

This guide gets the full stack running locally: infrastructure, backend, web frontend, and the Android app.

## Prerequisites

- Node.js 20.19+ or 22.12+
- npm
- Docker Desktop or compatible Docker Compose
- Groq API key
- Tavily API key
- Resend API key or SMTP credentials
- For the Android app: Android Studio, JDK 17, and an Android SDK with API 37

## 1. Install dependencies

This is not an npm workspace, so install in each package.

```bash
npm install
npm install --prefix Backend
npm install --prefix Frontend
```

The root install adds Biome, Lefthook, and Commitlint. The backend install runs `prisma generate` via `postinstall`.

## 2. Start infrastructure

```bash
docker compose -f docker/docker-compose.yml up -d
```

| Service | Container | Host port | Credentials |
| ------- | --------- | --------- | ----------- |
| PostgreSQL 17 | `gdg-postgres` | `5433` | user `gdg`, password `gdg_password`, database `gdg` |
| Redis 7 | `gdg-redis` | `6380` | no password |

Data is stored in Docker volumes.

## 3. Create environment files

```bash
cp Backend/.env.example Backend/.env
cp Frontend/.env.example Frontend/.env
```

On Windows PowerShell use `Copy-Item` instead of `cp`.

Set at least these in `Backend/.env`:

- `DATABASE_URL`
- `REDIS_URL`
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`
- `FRONTEND_URLS`
- `GROQ_API_KEY`
- `TAVILY_API_KEY`
- `MAIL_PROVIDER` and matching mail credentials

The example values match the Docker Compose ports. See [Architecture](architecture.md) for a map of the pieces and the root README for the full variable list.

## 4. Run migrations and seed

```bash
cd Backend
npm run prisma:migrate
npm run prisma:seed
```

The seed upserts the admin user. The password must be at least 12 characters and at most 72 UTF-8 bytes.

## 5. Start the API

```bash
cd Backend
npm run start:dev
```

- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/api/docs`

## 6. Start the web frontend

In another terminal:

```bash
cd Frontend
npm run dev
```

- Frontend: `http://localhost:5173`
- Admin login: `http://localhost:5173/admin/login` (use the seeded credentials)

## 7. Start the Android app (optional)

Open `Mobile/` in Android Studio and run the `app` configuration, or use the wrapper:

```bash
cd Mobile
./gradlew installDebug
```

On Windows PowerShell use `.\gradlew.bat`.

The default debug build targets `http://10.0.2.2:3000/api/v1`, the Android emulator alias for the host's `localhost`. For a physical device, use your machine's LAN IP:

```bash
./gradlew installDebug -Pdisasterwatch.apiBaseUrl=http://192.168.1.10:3000/api/v1
```

The app is citizen-facing only. Admin actions stay in the web dashboard.

## Optional: rebuild the RAG index

```bash
cd Backend
npm run rag:index
```

The first run may download the embedding model.

## Optional: run the pipeline manually

Use the "Search now" button in the admin dashboard, or:

```bash
curl -b cookies.txt \
  -X POST http://localhost:3000/api/v1/disasters/admin/pipeline/run \
  -H "x-csrf-token: YOUR_CSRF_TOKEN"
```

You must be signed in to get a session cookie and CSRF token. See [API reference](api-reference.md#auth).

## Verify the setup

| Check | Expected |
| ----- | -------- |
| `GET http://localhost:3000/api/v1/disasters` | `200` with an array of approved disasters |
| `http://localhost:3000/api/docs` | Swagger UI loads |
| `http://localhost:5173` | Citizen feed renders |
| `http://localhost:5173/admin/login` | Admin login form renders |
| Admin dashboard | Live indicator connects (SSE) |
| Android app | Feed loads, or shows sample dispatches with a retry banner |

## Common environment notes

- The Compose file maps PostgreSQL to `5433` and Redis to `6380`, not the defaults.
- `FRONTEND_URLS` is both the CORS allow-list and the base for email links.
- Without Groq/Tavily keys the pipeline cannot discover events; the rest of the app still runs.
- If mail credentials are missing, jobs fail until configured. The app logs a warning.
