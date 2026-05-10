import { z } from 'zod/v4';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { SME_METADATA, SME_MODEL, anthropic } from './client';

// Flat schema — Anthropic's structured outputs reject the `$defs` that Zod v4
// emits for discriminated unions. We expose every possible slot at the top
// level and the prompt tells the model which ones to fill per intent.
const IntentSchema = z.object({
  intent: z.enum([
    'INCOME_ENTRY',
    'EXPENSE_ENTRY',
    'PL_REQUEST',
    'TAX_QUERY',
    'LOAN_QUERY',
    'INVOICE_REQUEST',
    'CONFIRM',
    'CANCEL',
    'FREE_CHAT',
  ]),
  amount: z.number().positive().nullable().optional(),
  description: z.string().nullable().optional(),
  counterparty: z.string().nullable().optional(),
  paymentMethod: z.enum(['MOMO', 'CASH', 'BANK', 'CHEQUE']).nullable().optional(),
  year: z.number().int().min(2020).max(2100).nullable().optional(),
  month: z.number().int().min(1).max(12).nullable().optional(),
  customerName: z.string().nullable().optional(),
  itemsText: z.string().nullable().optional(),
});

type RawIntent = z.infer<typeof IntentSchema>;

export type ClassifiedIntent =
  | { intent: 'INCOME_ENTRY' | 'EXPENSE_ENTRY';
      amount: number;
      description?: string;
      counterparty?: string;
      paymentMethod?: 'MOMO' | 'CASH' | 'BANK' | 'CHEQUE'; }
  | { intent: 'PL_REQUEST'; year?: number; month?: number }
  | { intent: 'TAX_QUERY' }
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
    case 'INCOME_ENTRY':
    case 'EXPENSE_ENTRY':
      // Bail to FREE_CHAT if the model picked a transaction intent without an amount.
      if (raw.amount == null) return { intent: 'FREE_CHAT' };
      return {
        intent: raw.intent,
        amount: raw.amount,
        description: defined(raw.description),
        counterparty: defined(raw.counterparty),
        paymentMethod: defined(raw.paymentMethod),
      };
    case 'PL_REQUEST':
      return { intent: 'PL_REQUEST', year: defined(raw.year), month: defined(raw.month) };
    case 'INVOICE_REQUEST':
      return {
        intent: 'INVOICE_REQUEST',
        customerName: defined(raw.customerName),
        itemsText: defined(raw.itemsText),
      };
    default:
      return { intent: raw.intent };
  }
}

const INTENT_INSTRUCTIONS = `Classify the user's message into ONE intent and extract slots.

Intents:
- INCOME_ENTRY: the user is recording money received. Examples: "I received 50,000 today", "Injije 75,000 from sales", "Sold 2 bags for 30k cash".
- EXPENSE_ENTRY: the user is recording money spent. Examples: "Paid rent 80,000", "Bought stock for 120k via bank", "Spent 5k on transport".
- PL_REQUEST: the user wants the P&L summary or report. Examples: "Show me April's report", "How was last month?", "Mpabire raporo y'ukwezi".
- TAX_QUERY: the user is asking about taxes / RRA / VAT / income tax / deadlines.
- LOAN_QUERY: the user wants their loan readiness or to apply for a loan. Examples: "Am I ready for a bank loan?", "Nshaka inguzanyo".
- INVOICE_REQUEST: the user wants to create an invoice. Examples: "Make an invoice for X", "Kora invoice ya BK".
- CONFIRM: yes / yes please / OK / proceed / Emeza / Yego / Oui. Used in confirmation flows.
- CANCEL: no / cancel / nope / Oya / Non / Uretse / never mind.
- FREE_CHAT: general questions or conversational chatter that doesn't fit the categories above.

Slot extraction rules:
- amount: extract any amount mentioned (Rwandan Francs). Strip "RWF", commas, currency symbols. "50k" or "50,000" both → 50000. "1.2M" → 1200000. Required when intent is INCOME_ENTRY or EXPENSE_ENTRY.
- paymentMethod: MOMO if MTN/Airtel/MoMo mentioned, CASH if cash, BANK if bank/transfer, CHEQUE if cheque/check. Otherwise omit.
- description: a short clean description if provided (e.g. "stock purchase", "rent for May"). Otherwise omit.
- counterparty: customer or supplier name if mentioned. Otherwise omit.

If the message contains an amount AND it's clearly money received, choose INCOME_ENTRY (not FREE_CHAT). If clearly money spent, choose EXPENSE_ENTRY. If direction is ambiguous, prefer FREE_CHAT and let the assistant ask for clarification.`;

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
    metadata: SME_METADATA,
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
