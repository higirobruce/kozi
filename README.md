# SME Finance Assistant

Web chat assistant for Rwandan small business owners — track income & expenses, generate P&L reports, monitor RRA tax deadlines, and prepare loan packages. Conversational in Kinyarwanda, English, and French.

## Stack

- **Framework:** Next.js 14 App Router (TypeScript strict)
- **Monorepo:** Turborepo + pnpm workspaces
- **Database:** PostgreSQL 16 + Prisma ORM
- **Cache/Sessions:** Redis 7
- **AI:** Anthropic Claude API
- **Jobs:** BullMQ
- **UI:** Tailwind CSS + shadcn/ui + Recharts
- **PDF:** PDFKit

## Repo layout

```
sme/
├── apps/
│   └── api/            # Next.js 14 app (web chat + API routes)
├── packages/
│   ├── db/             # Prisma schema + client (@sme/db)
│   ├── types/          # Shared TypeScript types (@sme/types)
│   └── config/         # Shared ESLint base config (@sme/config)
├── docker-compose.yml  # Postgres + Redis
├── turbo.json
├── pnpm-workspace.yaml
├── IMPLEMENTATION_PLAN.md
└── SPECKIT.md
```

## Local setup

```bash
# 1. Install deps
pnpm install

# 2. Start Postgres + Redis
pnpm infra:up

# 3. Copy env
cp .env.example .env.local
# Fill in ANTHROPIC_API_KEY when you reach Phase 4

# 4. Run migrations + seed
pnpm db:migrate
pnpm db:seed

# 5. Start dev server (port 3001)
pnpm dev
```

## Day-1 dev mode

- Africa's Talking SMS is **stubbed** — OTPs are logged to the dev console.
- MTN MoMo Collections is **stubbed** — subscription flow is mocked until Phase 6.
- The dev OTP `123456` accepts for any phone number when `NODE_ENV=development`.

The only real external key needed before Phase 4 is `ANTHROPIC_API_KEY`.

## Useful scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Run Next.js on http://localhost:3001 |
| `pnpm db:migrate` | Run Prisma migrations |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm db:seed` | Seed test business + 30 transactions |
| `pnpm infra:up` | Start Postgres + Redis containers |
| `pnpm infra:down` | Stop containers |
| `pnpm lint` / `pnpm type-check` / `pnpm test` | Quality gates |

See `IMPLEMENTATION_PLAN.md` for the phased build plan and `SPECKIT.md` for the full product spec.
