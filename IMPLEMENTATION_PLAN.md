# SME Finance Assistant — Technical Implementation Plan
> Solo Developer · 6 Weeks · Web Chat · Standalone Product

---

## Overview

| | |
|---|---|
| **Product** | SME Finance Assistant |
| **Build context** | Solo developer |
| **Timeline** | 6 weeks |
| **Primary channel** | Web chat (sme.yourdomain.rw) |
| **Secondary channel** | WhatsApp (Phase 2 — not in this plan) |
| **Repo** | Fresh standalone repository — no shared codebase |

---

## API Keys — When You Actually Need Them

> **Answer to Claude Code's prompt:** Stub Africa's Talking and MTN MoMo. Only the Anthropic Claude API key is needed to start. Use hardcoded OTP `123456` in development.

| API | Needed For | Required By | Day 1 Action |
|---|---|---|---|
| **Anthropic Claude** | AI responses, narratives, intent parsing | Phase 3 | Get key now — add to `.env.local` |
| **Africa's Talking** | OTP via SMS for login | Phase 1 | Stub — hardcoded OTP in dev |
| **MTN MoMo Collections** | Subscription payments | Phase 6 | Stub — manual activation in dev/beta |
| **Meta WhatsApp API** | WhatsApp channel | Phase 2 (post-MVP) | Not needed — web chat only |

### Dev Stubs — Add on Day 1

```typescript
// lib/auth/otp.ts
export async function sendOTP(phone: string, otp: string) {
  if (process.env.NODE_ENV === 'development') {
    console.log(`[DEV] OTP for ${phone}: ${otp}`);
    return { success: true };
  }
  // Wire Africa's Talking here before beta deployment
}

// lib/payments/momo.ts
export async function initiateSubscriptionPayment(phone: string, amount: number) {
  if (process.env.NODE_ENV === 'development') {
    console.log(`[DEV] Payment stub: ${phone} → ${amount} RWF`);
    return { status: 'PENDING', referenceId: 'DEV-STUB-001' };
  }
  // Wire MTN MoMo Collections here in Phase 6
}
```

### `.env.local` for Day 1

```bash
# Required immediately
ANTHROPIC_API_KEY="sk-ant-..."

# Required before beta — stub until then
AT_API_KEY=""
AT_USERNAME=""
AT_SENDER_ID="SME-ASST"

# Required Phase 6 — stub until then
MTN_MOMO_SUBSCRIPTION_KEY=""
MTN_MOMO_API_USER=""
MTN_MOMO_API_KEY=""

# Required now
DATABASE_URL="postgresql://localhost:5432/sme_development"
REDIS_URL="redis://localhost:6379/0"
NEXTAUTH_SECRET="any-random-string-for-dev"
APP_URL="http://localhost:3001"
NODE_ENV="development"
TZ="Africa/Kigali"
```

---

## MVP Scope

### ✅ Included

- Phone OTP authentication
- Business onboarding (name, sector, RDB number, TIN)
- Income & expense recording via web chat
- Monthly P&L computation and display
- Rwanda RRA tax deadline tracking
- Loan readiness score with gap analysis
- Simple invoice generation
- PDF P&L report download
- PDF loan application package
- Claude AI responses in Kinyarwanda / English / French
- Web chat interface (desktop + mobile)
- Proactive notifications (tax deadlines, P&L digest, revenue alerts)
- Free vs Premium subscription tier
- MTN MoMo payment for subscription

### 🚫 Out of Scope (Post-MVP)

- WhatsApp channel
- USSD channel
- Multi-user / team access
- Automated RRA portal filing
- Bank API integrations (BK, BPR)
- Cooperative / SACCO group features
- Receipt photo scanning (OCR)
- Inventory management
- Staff payroll tracking
- Multi-currency support

---

## Phase 1 — Project Foundation
**Ship: Repo, database schema, and auth running locally**

### Repo & Environment
- Create new repository: `sme-assistant`
- Initialize Next.js 14 App Router with TypeScript strict mode
- Set up Turborepo monorepo: `apps/api`, `packages/db`, `packages/types`, `packages/config`
- Configure Tailwind CSS and shadcn/ui
- Configure ESLint, Prettier, and path aliases
- Set up PostgreSQL database: `sme_development`
- Set up Redis (local)
- Confirm app runs on port 3001

### Database Schema
- Write Prisma schema: `User`, `Business`, `BusinessTransaction`, `BusinessProfile`, `TaxRecord`, `Invoice`, `Subscription`, `ConversationSession`, `AuditLog`
- Run first migration: `npx prisma migrate dev --name init`
- Write seed script: one test business with 30 sample transactions across categories
- Verify schema in Prisma Studio

### Authentication
- `POST /api/auth/otp/send` — generate OTP, store in Redis (TTL 10 min), send via stub
- `POST /api/auth/otp/verify` — verify OTP, issue JWT, create session cookie
- Auth middleware protecting all `/sme` and `/api/sme` routes
- Phone number normalization: `0788XXXXXX` → `+250788XXXXXX`
- Dev behavior: OTP `123456` accepts for any number when `NODE_ENV=development`

### Business Onboarding API
- `POST /api/sme/business/create` — create business record linked to user
- `PATCH /api/sme/business/update` — update RDB number, TIN, sector, VAT status
- `GET /api/sme/business/me` — fetch authenticated user's business
- Encrypt TIN and RDB number at rest (AES-256 before writing to DB)
- Onboarding completion state tracked in Redis

**Phase complete when:** Full auth flow works locally with hardcoded OTP, business can be created and retrieved via API.

---

## Phase 2 — Transaction Engine
**Ship: Income and expenses can be recorded, retrieved, and queried reliably**

### Transaction API
- `POST /api/sme/transaction` — record a single income or expense entry
- `GET /api/sme/transaction/list` — paginated list, filterable by direction, category, date range
- `DELETE /api/sme/transaction/:id` — soft delete with audit log entry
- Input validation with Zod: amount, direction, category, paymentMethod, occurredAt, description
- All amounts stored in RWF as `Decimal(12,2)`
- Counterparty names hashed before storage if personal

### Category Classification
- `SMECategory` enum covers all income and expense types (see spec kit schema)
- Auto-suggest category from description keywords (simple keyword map, no ML needed at this stage)
- User can override suggested category in the confirmation step
- Unknown descriptions default to `OTHER_INCOME` or `OTHER_EXPENSE`

### Testing
- 15 unit tests covering: valid income entry, valid expense entry, missing required fields, invalid amount format, duplicate transaction reference, category override, soft delete behavior

**Phase complete when:** 30 seeded transactions retrievable with correct filtering; all 15 unit tests pass.

---

## Phase 3 — Core Business Logic
**Ship: P&L engine, tax calendar, loan scorer, and invoice generator all tested**

### P&L Engine (`lib/sme/pl.ts`)
- `computePL(businessId, year, month)` — returns full `PLReport`
- Revenue aggregation by `SMECategory`
- Expense aggregation by `SMECategory`
- Net profit and profit margin calculation
- Month-over-month delta (revenue, expenses, profit)
- Data completeness score (0–100): ratio of days with transactions to business days in period
- `GET /api/sme/report/pl?month=4&year=2026`

### Tax Engine (`lib/sme/tax.ts`)
- Rwanda RRA tax calendar hardcoded for 2026 (update via admin endpoint without redeploy)
- VAT quarterly deadlines: Q1 → Apr 30, Q2 → Jul 31, Q3 → Oct 31, Q4 → Jan 31
- Income tax annual deadline: March 31 of following year
- `getTaxStatus(businessId)` — returns array sorted by urgency (overdue first)
- `estimateVAT(businessId)` — last quarter revenue × 18% (labeled as estimate only)
- `estimateIncomeTax(businessId)` — annual profit × 30% above 1.2M RWF threshold
- `GET /api/sme/tax/status`

### Loan Readiness Scorer (`lib/sme/loan.ts`)
- `computeLoanScore(data)` — returns score 0–100 with weighted breakdown
- Five dimensions: revenue stability (25%), profitability (25%), data history (20%), formal registration (15%), tax compliance (15%)
- `identifyGaps()` — ordered list of actions to improve score
- `getRecommendedLenders(score)` — Rwanda-specific thresholds: BK/BPR/Equity (≥70), UNGUKA/Umwalimu SACCO (≥55), Umurenge SACCO (≥40), build profile further (<40)
- `GET /api/sme/loan/score`

### Invoice Generator (`lib/sme/invoice.ts`)
- `createInvoice(data)` — validates, computes totals, assigns auto-number `INV-2026-XXXX`
- VAT line (18%) included only if `business.vatRegistered === true`
- `POST /api/sme/invoice/create`
- `GET /api/sme/invoice/list`
- `GET /api/sme/invoice/:id`

### Testing
- P&L: compute against 3 scenarios (profitable month, loss month, breakeven) — verify manually
- Tax: assert correct due dates for all 4 quarters of 2026
- Loan scorer: run against 5 contrasting profiles — verify ranking makes intuitive sense
- Invoice: test with and without VAT, verify auto-numbering sequence

**Phase complete when:** All four engines return correct output against test scenarios.

---

## Phase 4 — Claude AI Integration
**Ship: Conversational AI working in Kinyarwanda, English, and French for all core flows**

### Claude Client (`lib/ai/client.ts`)
- Anthropic client initialisation with error handling and exponential backoff retry (3 attempts)
- Never pass raw transaction descriptions to Claude — aggregated summaries only
- Tag all API calls with `metadata: { product: 'sme-assistant' }` for billing visibility

### System Prompts (`lib/ai/sme-prompts.ts`)
- `SME_SYSTEM_PROMPT` — Rwanda SME context, RRA knowledge, tone (trusted accountant), language rules, disclaimer requirements
- `PL_REPORT_PROMPT(pl, language)` — structured P&L data → narrative summary + one strength + one concern + one next action
- `LOAN_PACKAGE_PROMPT(data)` — business profile → professional English bank submission narrative
- All prompts include hard instruction: never invent numbers not present in the input

### Streaming Chat Endpoint (`app/api/sme/chat/route.ts`)
- Receives message + session state
- Routes to structured response (card) or conversational response (streamed Claude) based on intent
- Intent types: `INCOME_ENTRY`, `EXPENSE_ENTRY`, `PL_REQUEST`, `TAX_QUERY`, `LOAN_QUERY`, `INVOICE_REQUEST`, `FREE_CHAT`
- Session state persisted in Redis (TTL 24hr from last message)

### Conversational Transaction Entry
- Amount extraction from natural language: "Injije 50,000" → `{ amount: 50000, direction: INBOUND }`
- Category suggestion from description keywords
- Mandatory confirmation step before writing to DB — user must confirm or correct
- Ambiguity handling: if category unclear, ask one follow-up question before saving

### AI Narrative Generation
- `generatePLNarrative(pl, language)` — 3–4 sentence warm summary per language
- `generateTaxGuidance(taxStatus, language)` — plain language explanation of what's due and what happens if overdue
- `generateLoanPackageNarrative(data)` — formal English, one page, for bank submission
- `generateInvoiceItems(freeText)` — parse "2 bags za cement @ 15,000" into structured line items

### Testing
- Send "Mpabire raporo y'ukwezi" in Kinyarwanda → verify Claude responds in Kinyarwanda with real P&L numbers
- Generate P&L narrative for profit, loss, and breakeven scenarios — verify Claude does not invent figures
- Generate loan narrative for weak profile and strong profile — verify appropriate tone difference
- Parse 5 varied free-text invoice descriptions — verify structured output

**Phase complete when:** All four narrative generators produce correct, language-appropriate output without hallucinating financial data.

---

## Phase 5 — Web Chat Interface
**Ship: Full usable web chat UI on desktop and mobile**

### Chat Shell
- `app/sme/page.tsx` — auth gate: redirect unauthenticated users to login, new businesses to onboarding
- `ChatWindow.tsx` — message list, auto-scroll to latest, skeleton loading state during Claude response
- `MessageBubble.tsx` — distinct agent and user styling, Kinyarwanda text renders correctly
- `InputBar.tsx` — text input, send on Enter, send button, quick action buttons row above input
- Language selector in header: `RW / EN / FR` — persisted to user profile

### Onboarding Flow (`OnboardingFlow.tsx`)
- Triggered on first login before chat is accessible
- Conversational step-by-step: business name → sector → RDB number (optional) → TIN (optional) → VAT status
- Each step is a chat bubble exchange, not a form
- Progress saved after each step — user can resume if they close the tab
- Completion unlocks the main chat interface

### Quick Action Buttons
- `[+ Inyungu]` — pre-fills income entry opening message
- `[+ Ibisofu]` — pre-fills expense entry opening message
- `[📊 Raporo]` — triggers P&L card for current month
- `[🧾 Invoice]` — opens invoice creation flow
- `[📅 Imisoro]` — triggers tax status card
- Buttons always visible above input bar — one tap to start any core flow

### Structured UI Cards (rendered as agent responses inside chat)
- `PLCard.tsx` — monthly P&L with Recharts bar chart (revenue vs expenses), download PDF button
- `TaxCard.tsx` — deadline list with status badges (OVERDUE / DUE SOON / CLEAR), RRA portal link
- `LoanReadinessCard.tsx` — score gauge, weighted breakdown, gap list with action items, recommended lenders
- `InvoicePreviewCard.tsx` — line items table, subtotal, VAT, total, confirm / edit / add VAT buttons

### Navigation
- `Sidebar.tsx` (desktop ≥768px) — navigation links, current business name, current month net profit snapshot
- `BottomNav.tsx` (mobile <768px) — tab bar with icons for main sections
- Active section highlighted in both layouts

### PDF Generation
- `app/api/sme/report/pl/route.ts` — PDFKit: business header, P&L table, Claude narrative, completeness warning if score < 70%, audit log entry on every download
- `app/api/sme/report/loan/route.ts` — PDFKit: business profile summary, financial performance table, Claude loan narrative, disclaimer footer
- Both PDFs delivered as file download via WhatsApp document message (Phase 2) or direct browser download (Phase 5)

### Mobile Responsiveness
- Test all views at 375px width (iPhone SE baseline)
- Chat bubbles wrap correctly on narrow screens
- Cards scroll horizontally or stack vertically on mobile
- Input bar remains pinned to bottom on mobile keyboard open

**Phase complete when:** Full journey works without errors: login → onboard → record 10 transactions → view P&L card → download PDF report.

---

## Phase 6 — Notifications, Subscriptions & Beta
**Ship: Proactive alerts running, subscription payments working, 10+ real users onboarded**

### BullMQ Notification Jobs
- Monthly P&L digest — 1st of every month, 08:00 Kigali time — delivered as chat notification card
- Tax deadline warnings — daily check, alert at 14 / 7 / 3 / 1 days before due date
- Weekly revenue digest — every Monday 08:00 — brief 3-line summary
- Low profit margin alert — evening check, flag if monthly margin drops below 10%
- Maximum 2 proactive messages per week per user to avoid notification fatigue

### Subscription Tier
- Free tier: 50 transactions/month, no PDF download, no loan package generation
- Premium tier (5,000 RWF/month): unlimited transactions, all PDF exports, loan package, priority response
- `Subscription` table tracks: tier, status, start, expiry, payment method
- Premium feature gate: show upgrade prompt with feature explanation when free user hits a locked action
- Grace period: 3 days after expiry before features lock — no surprise lockouts
- MTN MoMo Collections API: wire subscription payment flow (sandbox first, production before public launch)
- Manual activation fallback: admin can flip subscription status in DB for beta users paying informally

### Beta Deployment
- Deploy to VPS at `sme.yourdomain.rw`
- Nginx subdomain routing with SSL via Let's Encrypt (`certbot`)
- PM2 process management with auto-restart
- Production environment variables configured
- `npx prisma migrate deploy` on production database
- Wire Africa's Talking SMS OTP for real phone verification (replace dev stub)
- UptimeRobot free tier for basic availability monitoring

### Beta Testing (10–15 SME Owners)
- Recruit from personal network: market traders, salon owners, hardware shops, service providers
- Sit with first 3 users — observe without coaching, note every confusion point
- Track: Kinyarwanda input accuracy, amount parsing edge cases, tax deadline comprehension
- Fix critical bugs same day; log non-critical for post-beta backlog
- Collect: what did users ask for that doesn't exist yet?

### Final Hardening
- Security audit: all routes auth-protected, no cross-user data leakage possible
- Rate limiting: 60 requests/minute per user on chat endpoint (Redis-based)
- UI error boundaries: no blank screens on API failure — graceful error messages in Kinyarwanda
- Confirm all `AuditLog` entries writing correctly for every sensitive action
- Load test: 20 concurrent users (k6 or artillery)
- Tag release: `v0.1.0-mvp`
- Write README: local setup, environment variables, database migration, deployment steps

**Phase complete when:** 10+ real SME owners have completed onboarding and recorded at least one week of transactions.

---

## Risks & Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Kinyarwanda input parsing accuracy | High | Observe real users in Phase 6 beta — fix before wider launch |
| Claude API latency on slow connections | Medium | Streaming responses + skeleton loading states in UI |
| RRA tax calendar changes mid-year | Medium | Admin endpoint to update deadlines without redeployment |
| MTN MoMo Collections sandbox instability | Low | Manual subscription activation as fallback — never block shipping on this |
| Solo dev scope creep | High | Any feature not in the MVP scope list above is Phase 2 — no exceptions |

> **The critical path:** Phase 3 (business logic) must be correct before Phase 4 (Claude). Claude is only as accurate as the numbers you feed it. Do not move to Phase 4 until P&L, tax, and loan scorer pass all test scenarios.

---

## Claude Code Session Template

Start every session with this prompt:

```
I am building the SME Finance Assistant — a standalone web chat product
for Rwandan small business owners to track income, expenses, taxes,
and loan readiness.

Stack: Next.js 14 App Router, TypeScript strict, PostgreSQL 16,
Prisma ORM, Redis, BullMQ, Claude API, shadcn/ui, Tailwind CSS.

I am currently working on: [Phase name and feature being built].

Tasks for this session:
- [paste relevant tasks from this plan]

Rules:
- Africa's Talking and MTN MoMo are stubbed — do not ask for those keys
- Only real external key is ANTHROPIC_API_KEY
- Never store raw transaction descriptions in the database
- All financial data passed to Claude must be aggregated, never raw
- Encrypt TIN and RDB numbers before writing to DB

Start with: [specific first task]
```

---

*Plan version: 2.0 — May 2026*
*Product: SME Finance Assistant*
*Maintainer: Bruce / RISA*
