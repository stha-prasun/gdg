# Disaster Watch — Documentation

This directory holds the consolidated project documentation. The root [`README.md`](../README.md) is the high-level overview; the documents here go deeper into each area.

## Documents

| Document | What it covers |
| -------- | -------------- |
| [Architecture](architecture.md) | System components, data flow, monorepo layout, and design boundaries |
| [Getting started](getting-started.md) | Prerequisites, infrastructure, environment, migrations, and running every app |
| [API reference](api-reference.md) | Auth, subscribers, public feed, admin routes, SSE, and examples |
| [Database and data model](database.md) | Prisma models, enums, indexes, migrations, and relationships |
| [Disaster pipeline and RAG](disaster-pipeline.md) | Agents, thresholds, status transitions, deduplication, and safety advice |
| [Mobile app](mobile-app.md) | Android citizen app scope, architecture, configuration, and tests |
| [Authentication and security](security.md) | Sessions, CSRF, roles, rate limits, subscriber privacy, and hardening |
| [Deployment](deployment.md) | Backend/frontend/mobile builds, production checklist, and proxy notes |
| [Contributing](contributing.md) | Collaborators, branching, commits, hooks, and test matrix |
| [Troubleshooting](troubleshooting.md) | Common local and production issues |

## Deep-dive design notes

Module-level implementation plans remain next to the code they describe:

- [`Backend/src/module/auth/docs/login-implementation-plan.md`](../Backend/src/module/auth/docs/login-implementation-plan.md)
- [`Backend/src/module/disaster/docs/disaster-monitoring-implementation-plan.md`](../Backend/src/module/disaster/docs/disaster-monitoring-implementation-plan.md)
- [`Backend/src/module/disaster/docs/agents-implementation-plan.md`](../Backend/src/module/disaster/docs/agents-implementation-plan.md)
- [`Backend/src/module/disaster/docs/prisma-schema-plan.md`](../Backend/src/module/disaster/docs/prisma-schema-plan.md)
- [`Backend/src/module/subscriber/docs/subscriber-implementation-plan.md`](../Backend/src/module/subscriber/docs/subscriber-implementation-plan.md)
- [`Backend/src/module/mail/docs/mail-implementation-plan.md`](../Backend/src/module/mail/docs/mail-implementation-plan.md)
- [`Backend/src/module/queue/docs/queue-implementation-plan.md`](../Backend/src/module/queue/docs/queue-implementation-plan.md)
- [`Backend/src/module/rag/docs/rag-implementation-plan.md`](../Backend/src/module/rag/docs/rag-implementation-plan.md)

## Repository at a glance

| Path | Description |
| ---- | ----------- |
| `Backend/` | NestJS API, Prisma, BullMQ workers, agents, mail, RAG |
| `Frontend/` | React + Vite citizen feed and admin dashboard |
| `Mobile/` | Android citizen app (Kotlin + Jetpack Compose) |
| `docker/` | PostgreSQL and Redis via Docker Compose |
| `docs/` | This documentation set |
| `reference/` | Original Python prototype and static HTML mockups (not deployed) |

## Who this is for

- New contributors who need to run the stack locally.
- Maintainers deploying or operating the system.
- Reviewers checking API, data, and security behavior.
- Mobile and frontend developers integrating with the public API.
