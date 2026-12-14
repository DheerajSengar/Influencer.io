# Influencer.io — Microservices Architecture Blueprint

> Single source of architectural truth for the **Influencer Affiliate Marketing Platform** (`Creator App`, `Brand Web App`, `Admin Panel`).

---

## 1. Full Tree Hierarchy

```text
Influencer.io/
├── ARCHITECTURE.md                         # Master architecture & file lookup blueprint
├── README.md                               # Setup, scripts, and deployment guide
├── docker-compose.yml                      # PostgreSQL 16 (per-service schemas) + Redis 7
├── package.json                            # Root npm workspaces & orchestration scripts
├── packages/
│   └── shared/                             # @influencer-io/shared (auth context, RBAC, AES-256-GCM vault, rate limiter, event bus)
│       ├── src/
│       │   ├── auth.ts                     # extractGatewayContext, requireAuth, requireRole
│       │   ├── crypto.ts                   # AES-256-GCM encryptToken / decryptToken
│       │   ├── errors.ts                   # AppError & centralized errorHandler
│       │   ├── events.ts                   # Domain event publisher (social.linked, click.logged, commission.confirmed, payout.*)
│       │   └── rateLimit.ts                # SlidingRateLimiter & HTTP rate limit middleware
│       └── tests/shared.test.ts
├── services/
│   ├── identity-service/                   # Port 4001 | DB schema: identity
│   │   ├── prisma/schema.prisma            # User, SocialToken (YouTube/Instagram encrypted vault)
│   │   └── src/
│   │       ├── index.ts                    # Auth register/me, creator profile, admin creators
│   │       └── routes/social.routes.ts     # 9.1-9.3 YouTube OAuth, token refresh, video list
│   ├── catalog-service/                    # Port 4002 | DB schema: catalog
│   │   ├── prisma/schema.prisma            # Brand, Product, CommissionRule, AffiliateLink (platform, videoId, couponCode)
│   │   └── src/index.ts                    # Brand onboarding, products, rules, catalog, short links
│   ├── tracking-service/                   # Port 4003 | DB schema: tracking
│   │   ├── prisma/schema.prisma            # ClickLog (isBot, isDuplicate), AutoDmConfig, DmLog, YoutubeAutoReplyConfig, ReplyLog
│   │   ├── src/services/automation.service.ts # Bot detection, Meta Graph API, whole-word matcher, rotating replies
│   │   ├── src/index.ts                    # P4 fast 302 redirect, P5 Meta webhook + dedupe, 9.4 YouTube auto-reply
│   │   └── tests/tracking.test.ts
│   ├── finance-service/                    # Port 4004 | DB schema: finance
│   │   ├── prisma/schema.prisma            # Transaction (matchConfidence), CommissionLedger (immutable), Payout
│   │   ├── src/utils/ledger.ts             # Commission math & net ledger summarizer
│   │   ├── src/index.ts                    # P6 waterfall matching, P7 negative reversal ledger, P8 payouts, brand reports
│   │   └── tests/finance.test.ts
│   └── engagement-service/                 # Port 4005 | DB schema: engagement
│       ├── prisma/schema.prisma            # Notification, SupportTicket
│       └── src/index.ts                    # Event subscriber, Creator/Brand analytics, Admin overview, Notifications & Support
└── apps/
    ├── gateway/                            # Port 4000 | API Gateway / BFF
    │   └── src/index.ts                    # Firebase/Dev JWT check, rate limiting, REST & /r/:shortCode routing
    └── web/                                # Port 3000 | Next.js (App Router) + Tailwind CSS + Firebase Web SDK
        └── src/
            ├── context/AuthContext.tsx     # Role-aware auth state & authenticated API client
            ├── lib/                        # api.ts, firebase.ts, brand.ts, creator.ts, admin.ts
            ├── components/                 # AppShell.tsx, ClickChart.tsx, NotificationsAndSupport.tsx
            └── app/                        # /, /login, /creator/*, /brand/*, /admin/*
```

---

## 2. Microservices & Data Ownership

```mermaid
flowchart TB
    Web["Next.js Web App (:3000)"] --> GW["API Gateway / BFF (:4000)"]
    GW --> ID["identity-service (:4001)\n[schema: identity]"]
    GW --> CAT["catalog-service (:4002)\n[schema: catalog]"]
    GW --> TRK["tracking-service (:4003)\n[schema: tracking]"]
    GW --> FIN["finance-service (:4004)\n[schema: finance]"]
    GW --> ENG["engagement-service (:4005)\n[schema: engagement]"]
    ID -. "events: social.linked / reconnect_needed" .-> ENG
    TRK -. "events: click.logged" .-> ENG
    FIN -. "events: commission.confirmed / payout.*" .-> ENG
```

---

## 3. Feature-to-File Fast Lookup Matrix

| Feature / Domain | Primary Files |
| --- | --- |
| **API Gateway / BFF & Rate Limiting** | `apps/gateway/src/index.ts`, `packages/shared/src/rateLimit.ts` |
| **Auth, RBAC & YouTube OAuth (9.1–9.2)** | `services/identity-service/src/index.ts`, `services/identity-service/src/routes/social.routes.ts`, `packages/shared/src/crypto.ts` |
| **Brand Catalog, Rules & Video Links (9.3)** | `services/catalog-service/src/index.ts`, `apps/web/src/app/creator/catalog/page.tsx` |
| **P4 Fast Redirect, Bot Filter & Dedupe** | `services/tracking-service/src/index.ts`, `services/tracking-service/src/services/automation.service.ts` |
| **P5 Meta Auto DM & 9.4 YouTube Auto-Reply** | `services/tracking-service/src/index.ts`, `apps/web/src/app/creator/automations/page.tsx` |
| **P6 Waterfall Match & P7 Immutable Ledger** | `services/finance-service/src/index.ts`, `services/finance-service/src/utils/ledger.ts` |
| **P8 Payouts & Statements** | `services/finance-service/src/index.ts`, `apps/web/src/app/creator/earnings/page.tsx`, `apps/web/src/app/admin/payouts/page.tsx` |
| **Analytics, Notifications & Support** | `services/engagement-service/src/index.ts`, `apps/web/src/components/NotificationsAndSupport.tsx` |
