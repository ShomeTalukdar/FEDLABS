# FED Labs · Unify

Product studio site and full-stack **Unify** founder marketing workspace built by **FED Engineering** (Federation of Entrepreneurship Development, KIIT).

## Architecture

- **Marketing & Interactive Showcase (`/`, `/chat`, `/approvals`, `/analytics`)**
  - Warm Obsidian editorial landing page with custom WebGL fluid hero (`LiquidEmberBackground`), scroll-choreographed sections, playable 4-stage Unify preview (`Chat -> Approvals -> Channels/Accounts -> Runs`), standalone AI agent chat, interactive Approval Workflow Studio, and validated `/api/waitlist` early-access capture.
- **Team Workspace Platform (`/dashboard/[workspaceId]/*`, `/auth/*`, `/invite/[token]`)**
  - Multi-workspace team management, RBAC roles, content pipeline & scheduling, smart calendar, activity audit logs, NextAuth authentication (password + 6-digit Email OTP + OAuth), and Gmail OAuth team invitations backed by **Prisma + SQLite** (`DATABASE_URL`).
- **Growth Engine (`/dashboard/connections`, `/dashboard/trends`, `/dashboard/analytics`, `/dashboard/settings`)**
  - OAuth PKCE platform connectors, Reddit watch/queue/publish automation, YouTube & Reddit trend telemetry, and CVD-safe OKLCH analytics charts backed by **PostgreSQL** (`POSTGRES_URL`).

## Stack

- Next.js 16 (App Router, Turbopack) · React 19 · TypeScript
- Tailwind CSS v4 · Radix UI primitives · Framer Motion · Lenis
- `@phosphor-icons/react` · Prisma (`DATABASE_URL`) · `pg` (`POSTGRES_URL`)
- NextAuth v4 · Zod · Resend · Vitest

## Getting Started

```bash
npm install
cp .env.example .env.local
npx prisma generate
npx prisma db push
npm run dev
```

Open [http://localhost:3001](http://localhost:3001).

## Key Environment Variables

See [`.env.example`](./.env.example) for the complete list.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Prisma SQLite/DB connection string for Team Workspaces & NextAuth (e.g. `file:./dev.db`) |
| `POSTGRES_URL` | PostgreSQL connection string for Growth Engine connectors, Reddit automation, and trends (optional — Growth Engine routes degrade gracefully when unset) |
| `NEXTAUTH_SECRET` / `NEXTAUTH_URL` | NextAuth session signing & callback base URL |
| `LOCAL_USER_ID` | Optional single-user UUID fallback for local Growth Engine development |
| `NEXT_PUBLIC_FED_MAIN_URL` | Main FED Society URL for header/CTA/footer links (defaults to `https://www.fedkiit.com/`) |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js dev server on port **3001** |
| `npm run build` | Type-check and create production build |
| `npm run start` | Run production server |
| `npm test` | Run Vitest unit & integration test suite |
| `npm run lint` | Run ESLint across the project |
| `npm run db:migrate` | Apply SQL migrations in `db/migrations/` to `POSTGRES_URL` |
| `npm run cron:local` | Run local Reddit scrape/publish cron loop |

## Design System

Unified **Warm Obsidian** surface grammar (`#09090b` canvas, `#111113` primary surface, `#17171a` elevated surface, `rgba(255,255,255,0.08)` hairline borders, flat `#ff6200` ember accent with WCAG AA `#09090b` foreground contrast) paired with CVD-safe OKLCH data visualization tokens (`--viz-1`, `--viz-2`, `--viz-3`) and Space Grotesk + Geist + Geist Mono typography.
