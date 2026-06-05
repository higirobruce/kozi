# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

SME Finance Assistant — a web-chat assistant for Rwandan small business owners. Users track income/expenses conversationally, get monthly P&L narratives, RRA tax deadlines, loan-readiness scoring, and invoices. Responds in English (default), Kinyarwanda (`rw`), or French (`fr`). Status: `v0.1.0-mvp`.

## Commands

All commands run from the repo root unless noted. Turborepo fans them out to workspaces.

```bash
pnpm install                 # install (pnpm workspaces; pnpm@10, node >=20)
pnpm infra:up                # Postgres :5433 + Redis :6380 via docker-compose
pnpm db:migrate              # prisma migrate dev
pnpm db:seed                 # seed test business + 30 transactions
pnpm dev                     # Next.js on http://localhost:3001 (login: any RW phone, OTP 123456)
pnpm --filter @kozi/api worker   # BullMQ notification worker (separate process)

pnpm test                    # all vitest suites
pnpm type-check              # tsc --noEmit across workspaces
pnpm lint                    # next lint + eslint
pnpm db:studio               # Prisma Studio
```

Run a **single test file** (from `apps/api`): `pnpm --filter @kozi/api exec vitest run lib/sme/pl.test.ts`. Watch a file: `... vitest lib/sme/pl.test.ts`.

Trigger one notification job without the worker: `pnpm --filter @kozi/api exec tsx scripts/run-job-once.ts <job>` where `<job>` is `monthly-pl-digest | tax-deadline | weekly-revenue | low-margin | invoice-overdue`.

Ports 5433/6380 are deliberate — they avoid clashing with host-installed Postgres/Redis. `apps/api/.env.local` is a symlink to the repo-root `.env.local`.

## Architecture

Monorepo: **`apps/api`** is the only app (Next.js 14 App Router, the entire product) plus a standalone worker process. Three workspace packages: **`@kozi/db`** (Prisma schema + singleton client), **`@kozi/types`** (shared TS types), **`@kozi/config`** (eslint base). Both `prisma` and `pdfkit` are in `serverComponentsExternalPackages` in `next.config.mjs` — **PDF routes 500 with a missing `.afm` file if `pdfkit` is removed from that list.**

### Request shape

Every authenticated SME API route resolves the caller through `getCallerContext()` (`lib/sme/business-context.ts`), which reads the JWT session cookie, looks up the user's single Business, and returns a discriminated `{ ok, ctx: { userId, businessId } }` or a structured failure (401 UNAUTHENTICATED / 404 BUSINESS_NOT_FOUND). Routes return the failure's status directly rather than catching a throw. Auth is JWT-in-httpOnly-cookie (`jose`), phone-OTP login (dev OTP hardcoded `123456`). **Admin is a separate auth system** (`lib/admin/session.ts`, its own cookie + `ADMIN_KEY` static key for `/api/admin/subscription/activate`), with constant-time compare on login.

### Chat: the core flow (`app/api/sme/chat/route.ts`)

This is the heart of the product and the most complex file. A single SSE endpoint:

1. Resolves caller, rate-limits (`lib/api/rate-limit.ts`, 60/min chat), resolves/creates the `ChatThread` up-front and emits a `thread` event so the client can persist the id.
2. `runChatTurn` loads **conversation state from Redis** (`lib/ai/session-store.ts`, 24h sliding TTL) — this holds the `pending` action (a transaction or invoice awaiting yes/no confirmation) and the chosen language. Keep this state small; large data belongs in Postgres.
3. `classifyIntent` (`lib/ai/intent.ts`) calls Claude with a **flat Zod schema** to pick one of 9 intents and extract slots. The schema is intentionally flat (every slot at top level, all nullable) because Anthropic structured outputs reject the `$defs` that Zod v4 discriminated unions emit. `shape()` then narrows the raw result into a proper discriminated union; if a transaction intent comes back without an amount it falls back to `FREE_CHAT`.
4. A `switch` dispatches to per-intent handlers. Mutations (income/expense, invoices) are **two-turn**: the first turn emits a confirm card + sets `state.pending`; the next user "yes" hits `CONFIRM`, which reads `pending` and writes to Postgres. `CANCEL` clears it.
5. The stream emits typed `ChatEvent`s (`lib/ai/sse.ts`): `thread`, `text`, `card` (PL / TAX / LOAN / CONFIRM_TXN / TXN_SAVED / INVOICE_SAVED…), `state`, `usage`, `error`, `done`. The route accumulates text + cards + token usage and persists the whole turn to `ChatThreadMessage` in a `finally` block (best-effort — a DB hiccup still flushes `done`).

When adding a chat capability: extend the intent enum + slots in `intent.ts`, add a handler in `route.ts`, and add the card kind to the SSE event union + the client renderer.

### AI layer (`lib/ai/`)

- `client.ts` — lazy-singleton Anthropic client via a Proxy so importing never throws when `ANTHROPIC_API_KEY` is absent (unit tests that don't hit Claude still import freely). Default model `SME_MODEL = 'claude-opus-4-8'`. `cachedSystem()` wraps a system prompt with `cache_control: ephemeral` for prompt caching (5-min TTL, needs ≥4096 tokens to cache on Opus).
- `narratives.ts` — Claude-generated P&L / tax / invoice-item text, returns text + token counts.
- `intent.ts` uses `zod/v4` + `zodOutputFormat`; the rest of the codebase uses `zod` v3 for request validation. Keep them straight.

### Domain logic (`lib/sme/`)

Pure-ish compute modules, each unit-tested: `pl.ts` (P&L by category, MoM delta, completeness score), `tax.ts` (RRA calendar — VAT 18%, income tax 30%), `loan.ts` (5-dimension readiness scorer + lender recommendations), `invoice.ts` (per-business invoice numbering + VAT toggle), `classifier.ts` (keyword income/expense category classifier, EN + RW — separate from the Claude intent classifier), `subscription.ts` (FREE 50 txns/mo, PREMIUM, 3-day grace). Prefer adding logic here (testable, no I/O coupling) over inlining in routes.

### Data, money, and crypto

- `@kozi/db` exports a global-cached `prisma` singleton (re-exports all Prisma types). Models live in `packages/db/prisma/schema.prisma` (Business, BusinessTransaction, ChatThread/Message, Invoice, Subscription, TaxRecord, Notification, AuditLog, …).
- **Money is `Prisma.Decimal`** in the DB — construct with `new Prisma.Decimal(n)` and `.toString()` over the wire; never round-trip through JS floats.
- TIN and RDB numbers are **encrypted at rest** with AES-256-GCM (`lib/crypto.ts`, `FIELD_ENCRYPTION_KEY` 32-byte hex). Storage format is base64(iv|tag|ciphertext).

### Background jobs (`lib/notifications/`)

BullMQ on Redis. `scripts/worker.ts` registers cron schedules and starts the worker (PM2 in prod). The worker and `run-job-once.ts` are plain `tsx` processes — they **manually parse `.env.local`** (Next.js loads env implicitly; these don't). Jobs live in `lib/notifications/jobs/` and write `Notification` rows surfaced by the `NotificationsPanel`.

### Testing notes

Vitest, `environment: node`, only `lib/**/*.test.ts`. `vitest.setup.ts` injects deterministic env (a test `FIELD_ENCRYPTION_KEY`, `NEXTAUTH_SECRET`) and loads `.env.local` so live tests can pick up a real key. `*.live.test.ts` files (e.g. `narratives.live.test.ts`) make real Claude calls and are gated on `ANTHROPIC_API_KEY` being present. No real Redis/DB is touched by the default suite.

## Reference docs

`README.md` (capability table + setup), `SPECKIT.md` (full product spec), `IMPLEMENTATION_PLAN.md` (the six-phase plan), `DEPLOY.md` (VPS / PM2 / Nginx SSE config / certbot / manual MoMo activation).
