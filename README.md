# Influencer.io — Microservices Influencer Affiliate Marketing Platform

Microservices monorepo implementing the **Creator App**, **Brand Web App**, and **Admin Panel** behind an **API Gateway / BFF**, with per-service PostgreSQL schemas, Firebase Auth, fast non-blocking click tracking, Instagram Auto DM webhooks, YouTube OAuth & Comment Auto-Reply, and an immutable commission ledger.

## Services & Ports

| Package / Service | Port | Responsibility |
| --- | --- | --- |
| `apps/web` | `3000` | Next.js App Router frontend (Creator, Brand, Admin portals) |
| `apps/gateway` | `4000` | API Gateway / BFF (Firebase/Dev JWT check, rate limit, REST & `/r/*` proxy) |
| `services/identity-service` | `4001` | Auth, Creator/Admin user profiles, YouTube OAuth & encrypted Token Vault |
| `services/catalog-service` | `4002` | Brand onboarding, Products, Commission Rules, Platform/Video Affiliate Links |
| `services/tracking-service` | `4003` | Fast `P4` redirect + bot/dedupe, `P5` Meta Auto DM + `DmLog`, `9.4` YouTube Auto-Reply |
| `services/finance-service` | `4004` | `P6` waterfall sales matching, `P7` immutable commission ledger, `P8` payouts & reports |
| `services/engagement-service` | `4005` | Event bus subscriber, Analytics by platform/video, Notifications & Support Tickets |

## Quick Start

```bash
docker compose up -d
npm install
npm run db:generate
npm run db:push
npm run dev
```

## Verification

```bash
npm test
npm run lint
npm run build
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full service map and file lookup matrix.
