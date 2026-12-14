# Influencer.io — Influencer Affiliate Marketing Platform

Full-stack monorepo implementing the **Creator App**, **Brand Web App**, and **Admin Panel** with PostgreSQL/Prisma, Express, Next.js (App Router), Firebase Auth, Click Tracking, and Instagram Auto DM webhooks.

## Prerequisites

- Node.js 20+ and npm 10+
- Docker (for local PostgreSQL 16) or an existing PostgreSQL instance

## Quick Start

1. **Configure environment files**:
   - Copy `apps/api/.env.example` to `apps/api/.env`
   - Copy `apps/web/.env.example` to `apps/web/.env.local`
   - *(In local dev, `ALLOW_DEV_AUTH=true` lets you sign in across Creator, Brand, and Admin roles without Firebase keys.)*

2. **Start PostgreSQL & push schema**:
   ```bash
   docker compose up -d
   npm install
   npm run db:generate
   npm run db:push
   ```

3. **Run development servers**:
   ```bash
   npm run dev
   ```
   - Web App: `http://localhost:3000`
   - Express API: `http://localhost:4000` (`/api/health`)

## Scripts

- `npm run dev` — Start API (`4000`) and Web (`3000`) concurrently
- `npm test` — Run API unit tests (`apps/api/tests/core.test.ts`)
- `npm run lint` — Type-check `apps/api` and `apps/web`
- `npm run build` — Build both `apps/api` and `apps/web` for production

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete directory hierarchy, data flow, and feature-to-file lookup matrix.
