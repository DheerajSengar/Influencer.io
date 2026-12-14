# Influencer.io — System Architecture Blueprint

> Single source of architectural truth for the **Influencer Affiliate Marketing Platform** (`Creator App`, `Brand Web App`, `Admin Panel`).

---

## 1. Full Tree Hierarchy

```text
Influencer.io/
├── ARCHITECTURE.md                         # Master architecture & file lookup blueprint
├── README.md                               # Setup, scripts, and deployment guide
├── docker-compose.yml                      # Local PostgreSQL 16 database service
├── package.json                            # Root npm workspace & dev/build scripts
├── .gitignore                              # Git ignore rules
└── apps/
    ├── api/                                # Node.js + Express + Prisma + Firebase Admin API
    │   ├── .env.example                    # API environment variable template
    │   ├── package.json                    # API dependencies & scripts
    │   ├── tsconfig.json                   # TypeScript config (NodeNext)
    │   ├── prisma/
    │   │   └── schema.prisma               # PostgreSQL schema (Users, Brands, Products, Links, Clicks, Tx, Commissions, Payouts, AutoDM, Notifications)
    │   └── src/
    │       ├── index.ts                    # HTTP server entrypoint
    │       ├── app.ts                      # Express app setup (helmet, cors, morgan, routes, errorHandler)
    │       ├── config/
    │       │   ├── env.ts                  # Zod-validated environment configuration
    │       │   ├── prisma.ts               # Singleton PrismaClient instance
    │       │   └── firebase.ts             # Firebase Admin SDK initializer
    │       ├── middleware/
    │       │   ├── auth.ts                 # Firebase token / dev-header verification & requireRole RBAC guard
    │       │   └── errorHandler.ts         # AppError class & centralized Express error middleware
    │       ├── routes/
    │       │   ├── health.routes.ts        # GET /api/health (service + DB connectivity check)
    │       │   ├── auth.routes.ts          # POST /api/auth/register & GET /api/auth/me
    │       │   ├── brand.routes.ts         # Brand profile, product CRUD/import, commission rules, analytics
    │       │   ├── admin.routes.ts         # Admin brand verification, product & rule approvals
    │       │   ├── creator.routes.ts       # Creator profile, approved catalog, affiliate links, analytics
    │       │   ├── automation.routes.ts    # Creator Auto DM CRUD, media fetch, and comment simulator
    │       │   ├── webhook.routes.ts       # Meta Graph API webhook verification & comment event receiver
    │       │   ├── support.routes.ts       # Notifications & support tickets APIs
    │       │   └── tracking.routes.ts      # Public GET /r/:shortCode click logger & 302 redirect
    │       ├── services/
    │       │   └── metaGraph.service.ts    # Meta Graph API client, signature check, keyword match & DM dispatch
    │       ├── utils/
    │       │   ├── analytics.ts            # Shared daily click bucketing & timeframe helpers
    │       │   ├── commission.ts           # Commission calculation & product rule lookup helpers
    │       │   └── finance.ts              # Creator earnings ledger & available balance calculator
    │       └── ../tests/
    │           └── core.test.ts            # Unit tests for commissions, analytics, and Auto DM helpers
    └── web/                                # Next.js (App Router) + Tailwind CSS + Firebase Web SDK
        ├── .env.example                    # Frontend environment variable template
        ├── next.config.ts                  # Next.js configuration
        ├── package.json                    # Frontend dependencies & scripts
        ├── postcss.config.mjs              # PostCSS config for Tailwind
        ├── tailwind.config.ts              # Tailwind CSS configuration
        ├── tsconfig.json                   # TypeScript config (bundler)
        └── src/
            ├── context/
            │   └── AuthContext.tsx         # Role-aware auth state (Firebase + local dev session fallback)
            ├── lib/
            │   ├── api.ts                  # Typed fetch client for Express API
            │   ├── admin.ts                # Admin types & navigation config
            │   ├── brand.ts                # Brand types, nav config, and status badge helpers
            │   ├── creator.ts              # Creator types, nav config, and tracking URL helper
            │   └── firebase.ts             # Firebase Web SDK & GoogleAuthProvider setup
            ├── components/
            │   ├── AppShell.tsx            # Shared sidebar/topbar layout for Creator, Brand, Admin
            │   ├── ClickChart.tsx          # Shared daily click trend bar visualization
            │   └── NotificationsAndSupport.tsx # Shared notifications & support ticket view
            └── app/
                ├── globals.css             # Global Tailwind styles
                ├── layout.tsx              # Root layout wrapping AuthProvider
                ├── page.tsx                # Portal & role selection landing page
                ├── login/
                │   └── page.tsx            # Role-specific login/onboarding page
                ├── creator/
                │   ├── page.tsx            # Creator App dashboard
                │   ├── profile/
                │   │   └── page.tsx        # Creator profile & Instagram/YouTube connections
                │   ├── catalog/
                │   │   └── page.tsx        # Approved product discovery & link generator
                │   ├── links/
                │   │   └── page.tsx        # Affiliate links manager (copy, pause, delete)
                │   ├── automations/
                │   │   └── page.tsx        # Auto DM & comment reply studio + simulator
                │   ├── analytics/
                │   │   └── page.tsx        # Creator click & referrer analytics
                │   ├── earnings/
                │   │   └── page.tsx        # Creator earnings ledger, payout requests & CSV statements
                │   └── support/
                │       └── page.tsx        # Creator notifications & support tickets
                ├── brand/
                │   ├── page.tsx            # Brand Web App dashboard
                │   ├── verification/
                │   │   └── page.tsx        # Brand onboarding & verification form
                │   ├── products/
                │   │   └── page.tsx        # Product catalog CRUD & bulk JSON import
                │   ├── commission-rules/
                │   │   └── page.tsx        # Commission rule configuration & status
                │   ├── analytics/
                │   │   └── page.tsx        # Brand product click analytics
                │   ├── sales/
                │   │   └── page.tsx        # Brand sales conversion upload & attribution status
                │   ├── reports/
                │   │   └── page.tsx        # Brand sales & commission reports + CSV export
                │   └── support/
                │       └── page.tsx        # Brand notifications & support tickets
                └── admin/
                    ├── page.tsx            # Admin Panel overview dashboard
                    ├── brands/
                    │   └── page.tsx        # Brand verification approvals
                    ├── catalog/
                    │   └── page.tsx        # Product & commission rule reviews
                    ├── creators/
                    │   └── page.tsx        # Creator management & status toggle
                    ├── transactions/
                    │   └── page.tsx        # Transaction reconciliation & commission confirmation
                    ├── payouts/
                    │   └── page.tsx        # Admin payout processing & reference tracking
                    └── support/
                        └── page.tsx        # Admin notifications & ticket resolution
```

---

## 2. Architectural Layers

| Layer | Technology | Responsibility | Location |
| --- | --- | --- | --- |
| **Routing / Screens** | Next.js App Router | Role entry, login, Creator/Brand/Admin portals | `apps/web/src/app/**` |
| **UI Components** | React + Tailwind + Lucide | Shared navigation shell and portal widgets | `apps/web/src/components/**` |
| **State Management** | React Context (`AuthContext`) | Session state, role selection, Firebase/dev auth | `apps/web/src/context/AuthContext.tsx` |
| **API Client** | Fetch wrapper (`apiFetch`) | Authenticated HTTP requests to Express API | `apps/web/src/lib/api.ts` |
| **API & Middleware** | Express + Zod + Helmet | REST endpoints, Firebase ID token verification, RBAC | `apps/api/src/routes/**`, `apps/api/src/middleware/**` |
| **Data Models & DB** | Prisma ORM + PostgreSQL | Relational persistence across all 9+ core data stores | `apps/api/prisma/schema.prisma` |
| **External Configs** | Firebase Admin & Web SDK | Authentication & push notification foundation | `apps/api/src/config/firebase.ts`, `apps/web/src/lib/firebase.ts` |

---

## 3. Data Flow & State Lifecycle

```mermaid
flowchart LR
    U["User (Creator / Brand / Admin)"] --> Web["Next.js Web App (apps/web)"]
    Web -->|"Firebase Sign-In / Dev Session"| AuthCtx["AuthContext"]
    AuthCtx -->|"Bearer Token or x-dev-uid"| API["Express API (apps/api)"]
    API -->|"Verify Token"| FB["Firebase Admin SDK"]
    API -->|"RBAC (requireRole)"| Routes["API Routes"]
    Routes -->|"Prisma ORM"| PG["PostgreSQL (schema.prisma)"]
```

---

## 4. Feature-to-File Fast Lookup Matrix

| Feature / Domain | Primary Files |
| --- | --- |
| **Database Schema (All 9 DFD Stores + AutoDM)** | `apps/api/prisma/schema.prisma` |
| **Environment Config & Validation** | `apps/api/src/config/env.ts`, `apps/api/.env.example`, `apps/web/.env.example` |
| **Firebase Auth & RBAC Guard** | `apps/api/src/config/firebase.ts`, `apps/api/src/middleware/auth.ts` |
| **User Registration & Profile Sync** | `apps/api/src/routes/auth.routes.ts` |
| **Health Check** | `apps/api/src/routes/health.routes.ts` |
| **Frontend Auth State** | `apps/web/src/context/AuthContext.tsx`, `apps/web/src/lib/firebase.ts` |
| **Role Selection & Login UI** | `apps/web/src/app/page.tsx`, `apps/web/src/app/login/page.tsx` |
| **Creator App Shell & Dashboard** | `apps/web/src/app/creator/page.tsx`, `apps/web/src/lib/creator.ts`, `apps/web/src/components/AppShell.tsx` |
| **Creator Profile & Social Links** | `apps/api/src/routes/creator.routes.ts`, `apps/web/src/app/creator/profile/page.tsx` |
| **Creator Product Catalog & Links** | `apps/api/src/routes/creator.routes.ts`, `apps/web/src/app/creator/catalog/page.tsx`, `apps/web/src/app/creator/links/page.tsx` |
| **Tracking Engine & Click Analytics** | `apps/api/src/routes/tracking.routes.ts`, `apps/api/src/utils/analytics.ts`, `apps/web/src/components/ClickChart.tsx`, `apps/web/src/app/creator/analytics/page.tsx`, `apps/web/src/app/brand/analytics/page.tsx` |
| **Auto DM & Meta Webhook Engine** | `apps/api/src/services/metaGraph.service.ts`, `apps/api/src/routes/automation.routes.ts`, `apps/api/src/routes/webhook.routes.ts`, `apps/web/src/app/creator/automations/page.tsx` |
| **Brand Web App Shell & Dashboard** | `apps/web/src/app/brand/page.tsx`, `apps/web/src/lib/brand.ts`, `apps/web/src/components/AppShell.tsx` |
| **Brand Onboarding & Verification** | `apps/api/src/routes/brand.routes.ts`, `apps/web/src/app/brand/verification/page.tsx` |
| **Brand Products & Bulk Import** | `apps/api/src/routes/brand.routes.ts`, `apps/web/src/app/brand/products/page.tsx` |
| **Brand Commission Rules** | `apps/api/src/routes/brand.routes.ts`, `apps/web/src/app/brand/commission-rules/page.tsx` |
| **Admin Brand/Catalog Approvals** | `apps/api/src/routes/admin.routes.ts` |
| **Admin Panel Shell & Dashboard** | `apps/web/src/app/admin/page.tsx`, `apps/web/src/lib/admin.ts`, `apps/web/src/components/AppShell.tsx` |
| **Admin Brand, Catalog & Creator Ops** | `apps/api/src/routes/admin.routes.ts`, `apps/web/src/app/admin/brands/page.tsx`, `apps/web/src/app/admin/catalog/page.tsx`, `apps/web/src/app/admin/creators/page.tsx` |
| **Sales Upload & Commission Reconciliation** | `apps/api/src/utils/commission.ts`, `apps/api/src/routes/brand.routes.ts`, `apps/api/src/routes/admin.routes.ts`, `apps/web/src/app/brand/sales/page.tsx`, `apps/web/src/app/admin/transactions/page.tsx` |
| **Finance, Payouts & Statements** | `apps/api/src/utils/finance.ts`, `apps/api/src/routes/creator.routes.ts`, `apps/api/src/routes/admin.routes.ts`, `apps/web/src/app/creator/earnings/page.tsx`, `apps/web/src/app/admin/payouts/page.tsx` |
| **Brand Reports, Notifications & Support** | `apps/api/src/routes/support.routes.ts`, `apps/api/src/routes/brand.routes.ts`, `apps/web/src/components/NotificationsAndSupport.tsx`, `apps/web/src/app/brand/reports/page.tsx`, `apps/web/src/app/*/support/page.tsx` |
| **Core Unit Tests** | `apps/api/tests/core.test.ts` |
| **Local PostgreSQL Container** | `docker-compose.yml` |
