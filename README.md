# SME Finance Assistant

Web-chat assistant for Rwandan small business owners — track income & expenses conversationally, generate monthly P&L narratives, monitor RRA tax deadlines, prepare loan-readiness packages, and create simple invoices. Responds in English (default), Kinyarwanda, or French.

**Status:** v0.1.0-mvp — six phases shipped end-to-end. Visual polish + the live VPS deploy are still on you.

## Stack

- **Framework:** Next.js 14 App Router (TypeScript strict) + React 18
- **Monorepo:** Turborepo + pnpm workspaces
- **Database:** PostgreSQL 16 + Prisma ORM
- **Cache / sessions / queue:** Redis 7
- **AI:** Anthropic Claude (Opus 4.8 with adaptive thinking)
- **Background jobs:** BullMQ (Redis-backed)
- **UI:** Tailwind CSS + shadcn-style primitives + Recharts
- **PDFs:** PDFKit
- **Auth / SMS:** JWT cookies + Africa's Talking OTP (gated wiring; dev OTP `123456`)
- **Payments:** MTN MoMo Collections (stubbed in dev — manual activation supported)

## Repo layout

```
sme/
├── apps/
│   └── api/                # Next.js app + worker
│       ├── app/            # routes (pages, /api endpoints)
│       ├── components/     # chat UI, cards, onboarding, nav, notifications
│       ├── lib/            # ai, sme (pl/tax/loan/invoice), notifications, payments
│       ├── scripts/        # worker.ts, run-job-once.ts
│       └── vitest.config.ts
├── packages/
│   ├── db/                 # Prisma schema + client (@sme/db)
│   ├── types/              # shared TS types (@sme/types)
│   └── config/             # shared eslint base
├── scripts/load/chat.js    # k6 load test
├── docker-compose.yml      # Postgres :5433, Redis :6380
├── DEPLOY.md               # VPS / Nginx / PM2 / certbot notes
├── IMPLEMENTATION_PLAN.md  # the six-phase plan
└── SPECKIT.md              # full product spec
```

## Local setup

```bash
pnpm install                # 1. install deps
pnpm infra:up               # 2. Postgres + Redis containers
cp .env.example .env.local  # 3. fill in ANTHROPIC_API_KEY (others can stay blank in dev)
pnpm db:migrate             # 4. apply schema migrations
pnpm db:seed                # 5. seed test business + 30 transactions
pnpm dev                    # 6. http://localhost:3001 — sign in with phone, OTP 123456
pnpm --filter @sme/api worker  # 7. (optional) start the notification worker
```

## What's working today

| Capability | Surface |
|---|---|
| Phone-OTP login (Rwanda mobile prefixes) | `/login` + `/api/auth/otp/{send,verify}` |
| Business onboarding (name → sector → RDB → TIN → VAT) | `/sme` (auto-redirects) |
| Conversational income/expense entry with confirmation | chat at `/sme` |
| Direction-aware keyword classifier (EN + RW) | `lib/sme/classifier.ts` |
| Monthly P&L (revenue/expense by category, MoM delta, completeness score) | `GET /api/sme/report/pl` + `PLCard` |
| Rwanda RRA tax calendar + estimates (VAT 18%, income tax 30%) | `GET /api/sme/tax/status` + `TaxCard` |
| Loan readiness scorer (5-dimension) + recommended lenders | `GET /api/sme/loan/score` + `LoanReadinessCard` |
| Per-business invoice numbering + 18% VAT toggle | `POST /api/sme/invoice/create` + `InvoicePreviewCard` |
| Streaming chat with intent routing + Claude narratives | `POST /api/sme/chat` (SSE) |
| PDF reports (P&L + loan package) with audit logging | `GET /api/sme/report/{pl,loan}` |
| Subscription tier (FREE 50 txns/month, PREMIUM 5,000 RWF) + 3-day grace | `lib/sme/subscription.ts` |
| Manual subscription activation for beta users | `POST /api/admin/subscription/activate` (x-admin-key) |
| Proactive notifications (P&L digest / tax / weekly / low-margin) | BullMQ worker + `NotificationsPanel` |
| Rate limiting (60 req/min chat, 5 req/min OTP) | `lib/api/rate-limit.ts` |
| AES-256-GCM encryption for TIN + RDB | `lib/crypto.ts` |

## Useful scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Run Next.js on http://localhost:3001 |
| `pnpm --filter @sme/api worker` | Start the BullMQ notification worker |
| `pnpm --filter @sme/api exec tsx scripts/run-job-once.ts <job>` | Trigger one job manually (e.g. `tax-deadline`) |
| `pnpm db:migrate` / `db:studio` / `db:seed` | Prisma operations |
| `pnpm infra:up` / `infra:down` / `infra:logs` | Postgres + Redis containers |
| `pnpm test` | 65 unit tests including 2 live Claude calls (gated on `ANTHROPIC_API_KEY`) |
| `pnpm type-check` / `pnpm lint` | Quality gates |
| `k6 run scripts/load/chat.js` | 20-VU chat load test (set `SME_COOKIE`) |

## Deployment

See [`DEPLOY.md`](./DEPLOY.md) for the VPS bring-up: PM2 process management, Nginx with SSE-friendly config for the chat endpoint, Let's Encrypt SSL via certbot, and a smoke-test checklist. The plan accepts manual MoMo subscription activation during beta — the admin endpoint is documented there.

## Scope note

The plan calls for 10–15 SME-owner beta tests, real MoMo Collections wiring, and a public deploy at `sme.yourdomain.rw` — those are operational items handled outside the codebase. Everything you can ship from a developer machine is here, tagged `v0.1.0-mvp`.
