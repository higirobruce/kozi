import { z, ZodError } from 'zod';
import { Prisma, prisma } from '@kozi/db';
import { getCallerContext } from '@/lib/sme/business-context';
import { resolveCategory } from '@/lib/sme/classifier';
import { computePL } from '@/lib/sme/pl';
import { getTaxStatus } from '@/lib/sme/tax';
import { TaxFilingError, fileTaxDeclaration } from '@/lib/sme/tax-filing';
import { getLoanScoreForBusiness } from '@/lib/sme/loan';
import { computeTotals, createInvoice } from '@/lib/sme/invoice';
import { classifyIntent, type ClassifiedIntent } from '@/lib/ai/intent';
import {
  generateFreeChat,
  generateInvoiceItems,
  generatePLNarrative,
  generateTaxGuidance,
} from '@/lib/ai/narratives';
import { type Language } from '@/lib/ai/sme-prompts';
import {
  type ConvState,
  type PendingAction,
  type PendingTransaction,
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
    ? state.pending.kind === 'CONFIRM_TRANSACTIONS'
      ? `confirmation of ${state.pending.transactions.length} pending ${
          state.pending.transactions.length === 1 ? 'entry' : 'entries'
        }`
      : state.pending.kind === 'CONFIRM_INVOICE'
        ? 'confirmation of a pending invoice'
        : 'confirmation of a pending tax filing'
    : null;

  const intent = await classifyIntent({ message, pendingAction: pendingDescription });

  switch (intent.intent) {
    case 'CONFIRM':
      await handleConfirm({ userId, businessId, state, send });
      break;
    case 'CANCEL':
      handleCancel({ state, send });
      break;
    case 'TRANSACTION_ENTRY':
      await handleTransactionEntry({ userId, intent, state, send });
      break;
    case 'PL_REQUEST':
      await handlePLRequest({ businessId, intent, language, send });
      break;
    case 'TAX_QUERY':
      await handleTaxQuery({ businessId, language, send });
      break;
    case 'FILE_TAX':
      await handleFileTax({ businessId, intent, state, send });
      break;
    case 'LOAN_QUERY':
      await handleLoanQuery({ businessId, send });
      break;
    case 'INVOICE_REQUEST':
      await handleInvoiceRequest({ businessId, userId, intent, state, send });
      break;
    case 'FREE_CHAT':
    default:
      await handleFreeChat({ businessId, message, language, send });
      break;
  }

  await setConvState(userId, state);
}

// =========================================================
// Intent handlers
// =========================================================

function describeEntry(t: PendingTransaction): string {
  const kind = t.direction === 'INBOUND' ? 'income' : 'an expense';
  return `${kind} of **${t.amount.toLocaleString('en-US')} RWF** via ${t.paymentMethod.toLowerCase()}${
    t.description ? ` (${t.description})` : ''
  }`;
}

async function handleTransactionEntry(args: {
  userId: string;
  intent: Extract<ClassifiedIntent, { intent: 'TRANSACTION_ENTRY' }>;
  state: ConvState;
  send: (event: ChatEvent) => void;
}) {
  const { intent, state, send } = args;

  const transactions: PendingTransaction[] = intent.transactions.map((t) => ({
    direction: t.direction,
    amount: t.amount,
    paymentMethod: t.paymentMethod ?? 'CASH',
    description: t.description,
    counterparty: t.counterparty,
  }));

  const pending: PendingAction = { kind: 'CONFIRM_TRANSACTIONS', transactions };
  state.pending = pending;

  // One confirm card per entry — the client appends cards in order.
  for (const t of transactions) {
    send({
      type: 'card',
      card: 'CONFIRM_TXN',
      data: {
        direction: t.direction,
        amount: t.amount,
        paymentMethod: t.paymentMethod,
        description: t.description ?? null,
        counterparty: t.counterparty ?? null,
        autoCategoryHint: resolveCategory(t.description, t.direction),
      },
    });
  }
  send({ type: 'state', pending: pending.kind });

  const summary = transactions.map(describeEntry).join(' and ');
  const lead = transactions.length === 1 ? 'I have' : `I have ${transactions.length} entries:`;
  send({
    type: 'text',
    text: `${lead} ${summary}. Reply **yes** to save${
      transactions.length > 1 ? ' all' : ''
    }, or **no** to cancel.`,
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

  if (pending.kind === 'CONFIRM_TRANSACTIONS') {
    // Persist all entries atomically so a partial save can't happen.
    const created = await prisma.$transaction(
      pending.transactions.map((t) =>
        prisma.businessTransaction.create({
          data: {
            businessId,
            amount: new Prisma.Decimal(t.amount),
            direction: t.direction,
            category: resolveCategory(t.description, t.direction),
            paymentMethod: t.paymentMethod,
            description: t.description ?? null,
            counterparty: t.counterparty ?? null,
            occurredAt: new Date(),
          },
        }),
      ),
    );
    state.pending = null;
    for (const txn of created) {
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
    }
    send({ type: 'state', pending: null });
    send({
      type: 'text',
      text:
        created.length === 1
          ? `Saved as **${created[0]!.category}**. Anything else?`
          : `Saved ${created.length} entries. Anything else?`,
    });
    return;
  }

  if (pending.kind === 'CONFIRM_TAX_FILING') {
    try {
      const { filing, record } = await fileTaxDeclaration({
        businessId,
        taxType: pending.taxType,
        period: pending.period,
        amountDeclared: pending.amount,
      });
      state.pending = null;
      send({
        type: 'card',
        card: 'TAX_FILED',
        data: {
          id: record.id,
          taxType: pending.taxType,
          period: pending.period,
          amount: pending.amount,
          acknowledgementNo: filing.acknowledgementNo,
          paymentReference: filing.paymentReference,
          filedAt: filing.filedAt,
          stubbed: filing.status === 'STUBBED',
        },
      });
      send({ type: 'state', pending: null });
      send({
        type: 'text',
        text: `Filed your **${pending.taxType === 'VAT' ? 'VAT' : 'income tax'}** return for **${pending.period}**. RRA acknowledgement **${filing.acknowledgementNo}** — quote payment reference **${filing.paymentReference}** to settle${
          filing.status === 'STUBBED' ? '. (Test environment — no real declaration was filed with RRA.)' : '.'
        }`,
      });
    } catch (err) {
      state.pending = null;
      send({ type: 'state', pending: null });
      if (err instanceof TaxFilingError) {
        send({
          type: 'text',
          text:
            err.code === 'TIN_REQUIRED'
              ? 'I need your TIN before filing. Add it in Settings, then try again.'
              : `I couldn't file that return: ${err.message}`,
        });
        return;
      }
      throw err;
    }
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

function handleCancel(args: { state: ConvState; send: (event: ChatEvent) => void }) {
  // Mutate the local state — runChatTurn persists it at the end of the turn.
  // Clearing Redis directly here would be overwritten by that final write.
  args.state.pending = null;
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

async function handleFileTax(args: {
  businessId: string;
  intent: Extract<ClassifiedIntent, { intent: 'FILE_TAX' }>;
  state: ConvState;
  send: (event: ChatEvent) => void;
}) {
  const { businessId, intent, state, send } = args;

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { id: true, vatRegistered: true, tinNumber: true },
  });
  if (!business) throw new Error('BUSINESS_NOT_FOUND');

  if (!business.tinNumber) {
    send({
      type: 'text',
      text: 'Before I can file with RRA I need your TIN on file. Add it in Settings, then ask me again.',
    });
    return;
  }

  if (intent.taxType === 'VAT' && !business.vatRegistered) {
    send({
      type: 'text',
      text: "You're not registered for VAT, so there's no VAT return to file. Update your VAT status in Settings if that's changed.",
    });
    return;
  }

  // Pick the obligation to file: the explicitly named tax, else the most urgent due item.
  // Quarter-to-date items are awareness-only and never filable, so exclude them.
  const items = (await getTaxStatus(business)).filter((i) => !i.informational); // sorted by daysUntilDue (most urgent first)
  const target = intent.taxType ? items.find((i) => i.type === intent.taxType) : items[0];
  if (!target) {
    send({
      type: 'text',
      text: 'I couldn\'t find a tax obligation to file. Ask "what taxes do I owe?" to see your position first.',
    });
    return;
  }

  const taxType = target.type; // 'VAT' | 'INCOME_TAX'
  const period = intent.period ?? target.period;
  const amount = target.estimatedAmount;

  state.pending = { kind: 'CONFIRM_TAX_FILING', taxType, period, amount };

  send({
    type: 'card',
    card: 'CONFIRM_TAX_FILING',
    data: {
      taxType,
      period,
      amount,
      dueDate: target.dueDate.toISOString(),
      estimateLabel: target.estimateLabel,
    },
  });
  send({ type: 'state', pending: state.pending.kind });
  send({
    type: 'text',
    text: `Ready to file your **${taxType === 'VAT' ? 'VAT' : 'income tax'}** return for **${period}** — declared amount **${amount.toLocaleString(
      'en-US',
    )} RWF** (estimate). Reply **yes** to submit to RRA, or **no** to cancel.`,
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

async function handleFreeChat(args: {
  businessId: string;
  message: string;
  language: Language;
  send: (event: ChatEvent) => void;
}) {
  const business = await prisma.business.findUnique({
    where: { id: args.businessId },
    select: { name: true, sector: true },
  });

  const narrative = await generateFreeChat({
    message: args.message,
    language: args.language,
    businessName: business?.name ?? 'your business',
    sector: business?.sector ?? 'GENERAL',
  });
  args.send({ type: 'text', text: narrative.text });
  args.send({
    type: 'usage',
    inputTokens: narrative.inputTokens,
    outputTokens: narrative.outputTokens,
    cacheRead: narrative.cacheReadInputTokens,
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
