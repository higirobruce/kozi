import { z } from 'zod/v4';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { type Language } from './sme-prompts';
import { KOZI_METADATA, SME_MODEL, anthropic, cachedSystem } from './client';
import {
  INVOICE_ITEM_PARSER_INSTRUCTIONS,
  SME_SYSTEM_PROMPT,
  buildFreeChatUserMessage,
  buildInvoiceItemsUserMessage,
  buildLoanPackageUserMessage,
  buildPLNarrativeUserMessage,
  buildTaxGuidanceUserMessage,
} from './sme-prompts';
import type { PLReport } from '@/lib/sme/pl';
import type { TaxItem } from '@/lib/sme/tax';
import type { LoanScore } from '@/lib/sme/loan';

export type NarrativeResult = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
};

async function runNarrative(
  userMessage: string,
  options: { effort?: 'low' | 'medium' | 'high' | 'max'; maxTokens?: number } = {},
): Promise<NarrativeResult> {
  const response = await anthropic.messages.create({
    model: SME_MODEL,
    max_tokens: options.maxTokens ?? 8000,
    metadata: KOZI_METADATA,
    system: cachedSystem(SME_SYSTEM_PROMPT),
    thinking: { type: 'adaptive' },
    output_config: { effort: options.effort ?? 'medium' },
    messages: [{ role: 'user', content: userMessage }],
  });

  const text = response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .filter((s) => s.length > 0)
    .join('\n')
    .trim();

  return {
    text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheReadInputTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheCreationInputTokens: response.usage.cache_creation_input_tokens ?? 0,
  };
}

export function generatePLNarrative(args: {
  pl: PLReport;
  language: Language;
  businessName: string;
  sector: string;
}): Promise<NarrativeResult> {
  const userMessage = buildPLNarrativeUserMessage(
    args.pl,
    args.language,
    args.businessName,
    args.sector,
  );
  return runNarrative(userMessage, { maxTokens: 4000, effort: 'medium' });
}

export function generateTaxGuidance(args: {
  items: TaxItem[];
  language: Language;
}): Promise<NarrativeResult> {
  const userMessage = buildTaxGuidanceUserMessage(args.items, args.language);
  return runNarrative(userMessage, { maxTokens: 2500, effort: 'medium' });
}

export function generateLoanPackageNarrative(args: {
  businessName: string;
  sector: string;
  operatingSinceMonths: number;
  rdbRegistered: boolean;
  tinRegistered: boolean;
  avgMonthlyRevenue: number;
  avgMonthlyExpenses: number;
  avgMonthlyProfit: number;
  avgProfitMargin: number;
  loanScore: LoanScore;
  loanAmount?: number;
  loanPurpose?: string;
  targetBank?: string;
}): Promise<NarrativeResult> {
  const userMessage = buildLoanPackageUserMessage(args);
  return runNarrative(userMessage, { maxTokens: 8000, effort: 'high' });
}

export function generateFreeChat(args: {
  message: string;
  language: Language;
  businessName: string;
  sector: string;
}): Promise<NarrativeResult> {
  const userMessage = buildFreeChatUserMessage(args);
  // Short, low-effort replies — this path handles greetings and general Q&A,
  // not heavy analysis.
  return runNarrative(userMessage, { maxTokens: 800, effort: 'low' });
}

// =========================================================
// Invoice item parsing — structured outputs
// =========================================================

const InvoiceItemSchema = z.object({
  description: z.string().min(1),
  qty: z.number().positive(),
  unitPrice: z.number().nonnegative(),
});

const InvoiceItemsSchema = z.object({
  items: z.array(InvoiceItemSchema).min(1).max(50),
});

export type ParsedInvoiceItems = z.infer<typeof InvoiceItemsSchema>;

export async function generateInvoiceItems(text: string): Promise<{
  parsed: ParsedInvoiceItems;
  inputTokens: number;
  outputTokens: number;
}> {
  const response = await anthropic.messages.parse({
    model: SME_MODEL,
    max_tokens: 4000,
    metadata: KOZI_METADATA,
    system: INVOICE_ITEM_PARSER_INSTRUCTIONS,
    messages: [{ role: 'user', content: buildInvoiceItemsUserMessage(text) }],
    // SDK helper types target Zod v3 but the runtime accepts v4 schemas.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    output_config: { format: zodOutputFormat(InvoiceItemsSchema as any) },
  });

  if (!response.parsed_output) {
    throw new Error('Invoice item parsing failed — model did not return structured output');
  }

  return {
    parsed: response.parsed_output,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}
