import { z, ZodError } from 'zod';
import { Prisma, prisma } from '@sme/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { resolveCategory } from '@/lib/sme/classifier';
import { computePL } from '@/lib/sme/pl';
import { getTaxStatus } from '@/lib/sme/tax';
import { getLoanScoreForBusiness } from '@/lib/sme/loan';
import { computeTotals, createInvoice } from '@/lib/sme/invoice';
import { classifyIntent, type ClassifiedIntent } from '@/lib/ai/intent';
import {
  generateInvoiceItems,
  generatePLNarrative,
  generateTaxGuidance,
} from '@/lib/ai/narratives';
import { type Language } from '@/lib/ai/sme-prompts';
import {
  type ConvState,
  type PendingAction,
  clearPending,
  getConvState,
  setConvState,
} from '@/lib/ai/session-store';
import { type ChatEvent, encodeEvent, sseHeaders } from '@/lib/ai/sse';
import { RATE_LIMITS, consumeRateLimit } from '@/lib/api/rate-limit';
import { appendMessages, createThread, getThread } from '@/lib/chat/threads';

const Body = z.object({
  message: z.string().min(1).max(2000),
  language: z.enum(['en', 'rw', 'fr']).optional(),
  // .nullish() — the client sends `null` for a fresh thread; .optional()
  // alone would reject that.
  threadId: z.string().min(1).nullish(),
});

export async function POST(req: Request) {
  const caller = await getCallerContext();
  if (!caller.ok) {
    return Response.json({ error: caller.error }, { status: caller.status });
  }

  const limit = await consumeRateLimit(RATE_LIMITS.CHAT_PER_USER, caller.ctx.userId);
  if (!limit.ok) return limit.response;

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json({ error: 'INVALID_BODY', detail: err.flatten().fieldErrors }, { status: 400 });
    }
    return Response.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  // Resolve / create the thread up-front so we can announce it to the client
  // before the first event flushes.
  let threadId = body.threadId;
  if (threadId) {
    const owned = await getThread({ id: threadId, businessId: caller.ctx.businessId });
    if (!owned) {
      return Response.json({ error: 'THREAD_NOT_FOUND' }, { status: 404 });
    }
  } else {
    const created = await createThread({ businessId: caller.ctx.businessId });
    threadId = created.id;
  }
  const finalThreadId = threadId;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const collected = { agentText: '' as string, cards: [] as Array<{ kind: string; data: unknown }>, usage: undefined as { inputTokens: number; outputTokens: number; cacheRead?: number } | undefined };
      const send = (event: ChatEvent) => {
        if (event.type === 'text') {
          collected.agentText = collected.agentText
            ? `${collected.agentText}\n\n${event.text}`
            : event.text;
        } else if (event.type === 'card') {
          collected.cards.push({ kind: event.card, data: event.data });
        } else if (event.type === 'usage') {
          collected.usage = {
            inputTokens: event.inputTokens,
            outputTokens: event.outputTokens,
            cacheRead: event.cacheRead,
          };
        }
        controller.enqueue(encodeEvent(event));
      };

      // Announce the thread id immediately so the client can persist it.
      controller.enqueue(encodeEvent({ type: 'thread', threadId: finalThreadId }));

      try {
        await runChatTurn({
          userId: caller.ctx.userId,
          businessId: caller.ctx.businessId,
          message: body.message,
          language: body.language,
          send,
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        send({ type: 'error', error: 'CHAT_FAILED', detail });
      } finally {
        // Best-effort persistence — surfacing a partial transcript is better
        // than dropping the turn entirely on a single DB hiccup.
        try {
          await appendMessages({
            threadId: finalThreadId,
            businessId: caller.ctx.businessId,
            userText: body.message,
            agentText: collected.agentText,
            agentCards: collected.cards,
            usage: collected.usage,
          });
        } catch (persistErr) {
          console.error('[chat] persist failed:', persistErr);
        }
        send({ type: 'done' });
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}

// =========================================================
// Turn runner
// =========================================================

async function runChatTurn(args: {
  userId: string;
  businessId: string;
  message: string;
  language?: Language;
  send: (event: ChatEvent) => void;
}): Promise<void> {
  const { userId, businessId, message, send } = args;

  const state = await getConvState(userId);
  const language = args.language ?? state.language ?? 'en';
  state.language = language;

  const pendingDescription = state.pending
    ? state.pending.kind === 'CONFIRM_TRANSACTION'
      ? `confirmation of a pending ${state.pending.direction === 'INBOUND' ? 'income' : 'expense'} entry`
      : 'confirmation of a pending invoice'
    : null;

  const intent = await classifyIntent({ message, pendingAction: pendingDescription });

  switch (intent.intent) {
    case 'CONFIRM':
      await handleConfirm({ userId, businessId, state, send });
      break;
    case 'CANCEL':
      await handleCancel({ userId, send });
      break;
    case 'INCOME_ENTRY':
    case 'EXPENSE_ENTRY':
      await handleTransactionEntry({ userId, intent, state, send });
      break;
    case 'PL_REQUEST':
      await handlePLRequest({ businessId, intent, language, send });
      break;
    case 'TAX_QUERY':
      await handleTaxQuery({ businessId, language, send });
      break;
    case 'LOAN_QUERY':
      await handleLoanQuery({ businessId, send });
      break;
    case 'INVOICE_REQUEST':
      await handleInvoiceRequest({ businessId, userId, intent, state, send });
      break;
    case 'FREE_CHAT':
    default:
      send({
        type: 'text',
        text: 'Got it. The streaming free-chat handler is wired in the next iteration — for now I can record income/expenses, generate P&L, tax guidance, loan scores, and invoices. Try one of those.',
      });
      break;
  }

  await setConvState(userId, state);
}

// =========================================================
// Intent handlers
// =========================================================

async function handleTransactionEntry(args: {
  userId: string;
  intent: Extract<ClassifiedIntent, { intent: 'INCOME_ENTRY' | 'EXPENSE_ENTRY' }>;
  state: ConvState;
  send: (event: ChatEvent) => void;
}) {
  const { intent, state, send } = args;
  const direction = intent.intent === 'INCOME_ENTRY' ? 'INBOUND' : 'OUTBOUND';
  const paymentMethod = intent.paymentMethod ?? 'CASH';

  const pending: PendingAction = {
    kind: 'CONFIRM_TRANSACTION',
    direction,
    amount: intent.amount,
    paymentMethod,
    description: intent.description,
    counterparty: intent.counterparty,
  };

  state.pending = pending;

  send({
    type: 'card',
    card: 'CONFIRM_TXN',
    data: {
      direction,
      amount: intent.amount,
      paymentMethod,
      description: intent.description ?? null,
      counterparty: intent.counterparty ?? null,
      autoCategoryHint: resolveCategory(intent.description, direction),
    },
  });
  send({ type: 'state', pending: pending.kind });
  send({
    type: 'text',
    text: `I have ${direction === 'INBOUND' ? 'income' : 'an expense'} of **${intent.amount.toLocaleString('en-US')} RWF** via ${paymentMethod.toLowerCase()}${intent.description ? ` (${intent.description})` : ''}. Reply **yes** to save, or **no** to cancel.`,
  });
}

async function handleConfirm(args: {
  userId: string;
  businessId: string;
  state: ConvState;
  send: (event: ChatEvent) => void;
}) {
  const { businessId, state, send } = args;
  const pending = state.pending;
  if (!pending) {
    send({
      type: 'text',
      text: "There's nothing pending to confirm right now. Tell me what you'd like to do.",
    });
    return;
  }

  if (pending.kind === 'CONFIRM_TRANSACTION') {
    const category = resolveCategory(pending.description, pending.direction);
    const txn = await prisma.businessTransaction.create({
      data: {
        businessId,
        amount: new Prisma.Decimal(pending.amount),
        direction: pending.direction,
        category,
        paymentMethod: pending.paymentMethod,
        description: pending.description ?? null,
        counterparty: pending.counterparty ?? null,
        occurredAt: new Date(),
      },
    });
    state.pending = null;
    send({
      type: 'card',
      card: 'TXN_SAVED',
      data: {
        id: txn.id,
        direction: txn.direction,
        amount: txn.amount.toString(),
        category: txn.category,
        paymentMethod: txn.paymentMethod,
      },
    });
    send({ type: 'state', pending: null });
    send({
      type: 'text',
      text: `Saved as **${category}**. Anything else?`,
    });
    return;
  }

  if (pending.kind === 'CONFIRM_INVOICE') {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: { vatRegistered: true },
    });
    const invoice = await createInvoice({
      businessId,
      vatRegistered: business?.vatRegistered ?? false,
      customerName: pending.customerName,
      items: pending.items,
    });
    state.pending = null;
    send({
      type: 'card',
      card: 'INVOICE_SAVED',
      data: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        total: invoice.total.toString(),
        vatAmount: invoice.vatAmount.toString(),
      },
    });
    send({ type: 'state', pending: null });
    send({ type: 'text', text: `Created invoice **${invoice.invoiceNumber}**.` });
  }
}

async function handleCancel(args: { userId: string; send: (event: ChatEvent) => void }) {
  await clearPending(args.userId);
  args.send({ type: 'state', pending: null });
  args.send({ type: 'text', text: 'Cancelled. Nothing was saved.' });
}

async function handlePLRequest(args: {
  businessId: string;
  intent: Extract<ClassifiedIntent, { intent: 'PL_REQUEST' }>;
  language: Language;
  send: (event: ChatEvent) => void;
}) {
  const now = new Date();
  const year = args.intent.year ?? now.getUTCFullYear();
  const month = args.intent.month ?? now.getUTCMonth() + 1;

  const business = await prisma.business.findUnique({
    where: { id: args.businessId },
    select: { name: true, sector: true },
  });
  if (!business) throw new Error('BUSINESS_NOT_FOUND');

  const pl = await computePL(args.businessId, year, month);
  args.send({ type: 'card', card: 'PL', data: pl });

  const narrative = await generatePLNarrative({
    pl,
    language: args.language,
    businessName: business.name,
    sector: business.sector,
  });
  args.send({ type: 'text', text: narrative.text });
  args.send({
    type: 'usage',
    inputTokens: narrative.inputTokens,
    outputTokens: narrative.outputTokens,
    cacheRead: narrative.cacheReadInputTokens,
  });
}

async function handleTaxQuery(args: {
  businessId: string;
  language: Language;
  send: (event: ChatEvent) => void;
}) {
  const business = await prisma.business.findUnique({
    where: { id: args.businessId },
    select: { id: true, vatRegistered: true },
  });
  if (!business) throw new Error('BUSINESS_NOT_FOUND');

  const items = await getTaxStatus(business);
  args.send({ type: 'card', card: 'TAX', data: { items } });

  const narrative = await generateTaxGuidance({ items, language: args.language });
  args.send({ type: 'text', text: narrative.text });
  args.send({
    type: 'usage',
    inputTokens: narrative.inputTokens,
    outputTokens: narrative.outputTokens,
    cacheRead: narrative.cacheReadInputTokens,
  });
}

async function handleLoanQuery(args: {
  businessId: string;
  send: (event: ChatEvent) => void;
}) {
  const score = await getLoanScoreForBusiness(args.businessId);
  args.send({ type: 'card', card: 'LOAN', data: score });
  args.send({
    type: 'text',
    text: `Your loan readiness score is **${score.score}/100**. ${
      score.gaps.length
        ? `Top gap: ${score.gaps[0]?.label}.`
        : 'No major gaps detected.'
    } Recommended lenders: ${score.recommendedLenders.join(', ')}.`,
  });
}

async function handleInvoiceRequest(args: {
  businessId: string;
  userId: string;
  intent: Extract<ClassifiedIntent, { intent: 'INVOICE_REQUEST' }>;
  state: ConvState;
  send: (event: ChatEvent) => void;
}) {
  const { intent, businessId, state, send } = args;

  if (!intent.customerName || !intent.itemsText) {
    send({
      type: 'text',
      text: "I'll start the invoice. Tell me the customer's name and the line items (e.g. \"Bank of Kigali — 2 cement bags @ 15,000\").",
    });
    return;
  }

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { vatRegistered: true },
  });
  if (!business) throw new Error('BUSINESS_NOT_FOUND');

  const parsed = await generateInvoiceItems(intent.itemsText);
  const totals = computeTotals(parsed.parsed.items, business.vatRegistered);

  state.pending = {
    kind: 'CONFIRM_INVOICE',
    customerName: intent.customerName,
    items: parsed.parsed.items,
  };

  send({
    type: 'card',
    card: 'INVOICE_PREVIEW',
    data: {
      customerName: intent.customerName,
      items: totals.items,
      subtotal: totals.subtotal,
      vatAmount: totals.vatAmount,
      total: totals.total,
      vatApplied: business.vatRegistered,
    },
  });
  send({ type: 'state', pending: state.pending.kind });
  send({
    type: 'text',
    text: `Invoice for **${intent.customerName}**, total **${totals.total.toLocaleString('en-US')} RWF**${business.vatRegistered ? ' (incl. 18% VAT)' : ''}. Reply **yes** to save.`,
  });
}
