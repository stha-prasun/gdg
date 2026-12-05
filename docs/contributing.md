# Contributing

## Collaborators

| Name | GitHub |
| ---- | ------ |
| Prasun Shrestha | [@stha-prasun](https://github.com/stha-prasun) |
| Umang | [@UmangKan](https://github.com/UmangKan) |
| Ankit | [@Ankit0921](https://github.com/Ankit0921) |
| Rehan Basnet | [@RehanBasnet](https://github.com/RehanBasnet) |

## Repository conventions

- This is **not** an npm workspace. Install and run each package separately.
- Do not commit `.env` files; use `.env.example`.
- Do not commit generated Prisma code, build output, coverage, or `node_modules`.
- Keep `reference/` for historical context only; it is not deployed.

## Branches

Use a short, descriptive branch name:

```text
feat/<short-description>
fix/<short-description>
docs/<short-description>
chore/<short-description>
```

Example: `feat/mobile-country-filter`.

## Commits

Commits must follow Conventional Commits; Commitlint enforces this on `commit-msg`.

```text
<type>(<optional scope>): <subject>
```

Common types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `style`, `perf`, `build`, `ci`.

Examples:

```text
feat(mobile): add country filter chips
fix(mail): dedupe subscriber alerts before enqueue
docs: add architecture and deployment guides
```

## Hooks

The root install runs `lefthook install` via `prepare`.

- **pre-commit** — runs Biome on staged JS/TS/JSON/CSS/Markdown files and re-stages fixes.
- **commit-msg** — runs Commitlint.

Biome ignores generated Prisma code, migrations, the RAG index, and `docs/`.

## Local checks

Root:

```bash
npm run lint
npm run lint:fix
npm run format
```

Backend:

```bash
cd Backend
npm run lint
npm test
npm run build
```

Frontend:

```bash
cd Frontend
npm run lint
npm run build
```

Mobile:

```bash
cd Mobile
./gradlew testDebugUnitTest
./gradlew assembleDebug
```

On Windows PowerShell use `.\gradlew.bat`.

## Test matrix

| Area | Command | Needs |
| ---- | ------- | ----- |
| Backend unit | `cd Backend; npm test` | Node only |
| Backend e2e | `cd Backend; npm run test:e2e` | PostgreSQL, Redis, seeded admin |
| Frontend | `cd Frontend; npm run build` | Node only |
| Mobile JVM | `cd Mobile; ./gradlew testDebugUnitTest` | JDK 17 |
| Mobile UI | `cd Mobile; ./gradlew connectedDebugAndroidTest` | Emulator/device |

There is no frontend test runner yet.

## Pull requests

1. Branch from `main`.
2. Keep the change focused; avoid unrelated formatting churn.
3. Run the checks for the areas you touched.
4. Describe the change, the motivation, and how it was verified.
5. Update the relevant doc in `docs/` or the root README when behavior changes.

## Coding notes

- Backend: NestJS modules under `Backend/src/module/`; keep controllers thin and put logic in services.
- Frontend: Redux Toolkit slices under `Frontend/src/store/slices`; API calls in `Frontend/src/lib`.
- Mobile: keep domain/state logic Android-free where practical so it can be unit tested on the JVM.
- Do not add comments that restate obvious code; prefer clear names.
