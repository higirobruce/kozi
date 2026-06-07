import { z } from 'zod/v4';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { KOZI_METADATA, SME_MODEL, anthropic } from './client';

// Flat-ish schema — Anthropic's structured outputs reject the `$defs` that
// Zod v4 emits for discriminated unions, so we keep a single top-level object
// and let the prompt decide which slots to fill. `transactions` is a plain
// array of simple objects (no unions), which serializes inline without $defs.
const TransactionItemSchema = z.object({
  direction: z.enum(['INBOUND', 'OUTBOUND']),
  amount: z.number().positive(),
  description: z.string().nullable().optional(),
  counterparty: z.string().nullable().optional(),
  paymentMethod: z.enum(['MOMO', 'CASH', 'BANK', 'CHEQUE']).nullable().optional(),
});

const IntentSchema = z.object({
  intent: z.enum([
    'TRANSACTION_ENTRY',
    'PL_REQUEST',
    'TAX_QUERY',
    'FILE_TAX',
    'LOAN_QUERY',
    'INVOICE_REQUEST',
    'CONFIRM',
    'CANCEL',
    'FREE_CHAT',
  ]),
  // One entry per distinct transaction in the message — a single message may
  // record income and an expense at once (e.g. "got paid 4M, paid staff 1.5M").
  transactions: z.array(TransactionItemSchema).nullable().optional(),
  year: z.number().int().min(2020).max(2100).nullable().optional(),
  month: z.number().int().min(1).max(12).nullable().optional(),
  customerName: z.string().nullable().optional(),
  itemsText: z.string().nullable().optional(),
  // FILE_TAX slots
  taxType: z.enum(['VAT', 'INCOME_TAX']).nullable().optional(),
  period: z.string().nullable().optional(),
});

type RawIntent = z.infer<typeof IntentSchema>;

export type TransactionEntry = {
  direction: 'INBOUND' | 'OUTBOUND';
  amount: number;
  description?: string;
  counterparty?: string;
  paymentMethod?: 'MOMO' | 'CASH' | 'BANK' | 'CHEQUE';
};

export type ClassifiedIntent =
  | { intent: 'TRANSACTION_ENTRY'; transactions: TransactionEntry[] }
  | { intent: 'PL_REQUEST'; year?: number; month?: number }
  | { intent: 'TAX_QUERY' }
  | { intent: 'FILE_TAX'; taxType?: 'VAT' | 'INCOME_TAX'; period?: string }
  | { intent: 'LOAN_QUERY' }
  | { intent: 'INVOICE_REQUEST'; customerName?: string; itemsText?: string }
  | { intent: 'CONFIRM' }
  | { intent: 'CANCEL' }
  | { intent: 'FREE_CHAT' };

function defined<T>(v: T | null | undefined): T | undefined {
  return v == null ? undefined : v;
}

function shape(raw: RawIntent): ClassifiedIntent {
  switch (raw.intent) {
    case 'TRANSACTION_ENTRY': {
      const transactions: TransactionEntry[] = (raw.transactions ?? [])
        .filter((t) => t.amount != null && t.amount > 0)
        .map((t) => ({
          direction: t.direction,
          amount: t.amount,
          description: defined(t.description),
          counterparty: defined(t.counterparty),
          paymentMethod: defined(t.paymentMethod),
        }));
      // Bail to FREE_CHAT if the model picked the transaction intent but
      // produced no usable entries (e.g. mentioned money with no amount).
      if (transactions.length === 0) return { intent: 'FREE_CHAT' };
      return { intent: 'TRANSACTION_ENTRY', transactions };
    }
    case 'PL_REQUEST':
      return { intent: 'PL_REQUEST', year: defined(raw.year), month: defined(raw.month) };
    case 'INVOICE_REQUEST':
      return {
        intent: 'INVOICE_REQUEST',
        customerName: defined(raw.customerName),
        itemsText: defined(raw.itemsText),
      };
    case 'FILE_TAX':
      return { intent: 'FILE_TAX', taxType: defined(raw.taxType), period: defined(raw.period) };
    default:
      return { intent: raw.intent };
  }
}

const INTENT_INSTRUCTIONS = `Classify the user's message into ONE intent and extract slots.

Intents:
- TRANSACTION_ENTRY: the user is recording money received and/or money spent. A SINGLE message may contain MULTIPLE transactions — emit one entry in \`transactions\` for each. Examples: "I received 50,000 today" (one INBOUND), "Paid rent 80,000" (one OUTBOUND), "I got paid 4M and paid the staff 1.5M" (one INBOUND of 4,000,000 + one OUTBOUND of 1,500,000), "Injije 75,000 from sales" (one INBOUND).
- PL_REQUEST: the user wants the P&L summary or report. Examples: "Show me April's report", "How was last month?", "Mpabire raporo y'ukwezi".
- TAX_QUERY: the user is ASKING ABOUT taxes / RRA / VAT / income tax / deadlines or amounts owed. Examples: "How much VAT do I owe?", "When is my tax due?", "Ese mfite umusoro?".
- FILE_TAX: the user wants to FILE / SUBMIT / DECLARE a tax return to RRA (an action, not a question). Examples: "File my Q1 VAT", "Submit my VAT return", "Declare my income tax for 2025", "Tanga umusoro wanjye wa Q1". Extract: taxType (VAT or INCOME_TAX) if stated; period as "YYYY-Qn" for a VAT quarter (e.g. "2026-Q1") or "YYYY" for an income-tax year (e.g. "2025") if stated. Omit a slot if the user didn't specify it.
- LOAN_QUERY: the user wants their loan readiness or to apply for a loan. Examples: "Am I ready for a bank loan?", "Nshaka inguzanyo".
- INVOICE_REQUEST: the user wants to create an invoice. Examples: "Make an invoice for X", "Kora invoice ya BK".
- CONFIRM: yes / yes please / OK / proceed / Emeza / Yego / Oui. Used in confirmation flows.
- CANCEL: no / cancel / nope / Oya / Non / Uretse / never mind.
- FREE_CHAT: general questions or conversational chatter that doesn't fit the categories above.

Slot extraction rules:
- transactions: one object per distinct transaction in the message. For each entry set:
  - direction: INBOUND when money is received (sale, payment in, loan received), OUTBOUND when money is spent (purchase, bill, rent, salary, tax paid).
  - amount: the amount in Rwandan Francs. Strip "RWF", commas, currency symbols. "50k"/"50,000" → 50000, "1.2M" → 1200000, "4M" → 4000000. Record the stated amount as-is even if it is described as "tax inclusive". Required for every entry.
  - paymentMethod: MOMO if MTN/Airtel/MoMo mentioned, CASH if cash, BANK if bank/transfer, CHEQUE if cheque/check. Otherwise omit.
  - description: a short clean description if provided (e.g. "stock purchase", "rent for May", "staff salaries"). Otherwise omit.
  - counterparty: customer or supplier name if mentioned. Otherwise omit.

Choose TRANSACTION_ENTRY whenever at least one amount of money clearly moving in or out is present (even if the message mixes both directions). Only fall back to FREE_CHAT when money is mentioned but no direction is determinable.`;

export async function classifyIntent(args: {
  message: string;
  pendingAction?: string | null;
}): Promise<ClassifiedIntent> {
  const context = args.pendingAction
    ? `\n\nContext: the user is currently being asked for ${args.pendingAction}. They may simply be saying yes/no.`
    : '';

  const response = await anthropic.messages.parse({
    model: SME_MODEL,
    max_tokens: 1500,
    metadata: KOZI_METADATA,
    thinking: { type: 'disabled' },
    system: INTENT_INSTRUCTIONS,
    messages: [
      {
        role: 'user',
        content: `Classify this message:${context}\n\n"""${args.message}"""`,
      },
    ],
    // SDK helper types target Zod v3 but the runtime accepts v4 schemas.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    output_config: { format: zodOutputFormat(IntentSchema as any) },
  });

  if (!response.parsed_output) {
    return { intent: 'FREE_CHAT' };
  }
  return shape(response.parsed_output);
}
