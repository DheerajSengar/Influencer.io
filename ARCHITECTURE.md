# Influencer.io — System Architecture Blueprint

> Single source of architectural truth for the **Influencer Affiliate Marketing Platform** (`Creator App`, `Brand Web App`, `Admin Panel`).

---

## 1. Full Tree Hierarchy

```text
Influencer.io/
├── ARCHITECTURE.md                         # Master architecture & file lookup blueprint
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
    │       └── routes/
    │           ├── health.routes.ts        # GET /api/health (service + DB connectivity check)
    │           └── auth.routes.ts          # POST /api/auth/register & GET /api/auth/me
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
            │   └── firebase.ts             # Firebase Web SDK & GoogleAuthProvider setup
            ├── components/
            │   └── AppShell.tsx            # Shared sidebar/topbar layout for Creator, Brand, Admin
            └── app/
                ├── globals.css             # Global Tailwind styles
                ├── layout.tsx              # Root layout wrapping AuthProvider
                ├── page.tsx                # Portal & role selection landing page
                ├── login/
                │   └── page.tsx            # Role-specific login/onboarding page
                ├── creator/
                │   └── page.tsx            # Creator App dashboard
                ├── brand/
                │   └── page.tsx            # Brand Web App dashboard
                └── admin/
                    └── page.tsx            # Admin Panel dashboard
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
| **Creator App Shell & Dashboard** | `apps/web/src/app/creator/page.tsx`, `apps/web/src/components/AppShell.tsx` |
| **Brand Web App Shell & Dashboard** | `apps/web/src/app/brand/page.tsx`, `apps/web/src/components/AppShell.tsx` |
| **Admin Panel Shell & Dashboard** | `apps/web/src/app/admin/page.tsx`, `apps/web/src/components/AppShell.tsx` |
| **Local PostgreSQL Container** | `docker-compose.yml` |
