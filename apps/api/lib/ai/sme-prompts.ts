import type { PLReport } from '@/lib/sme/pl';
import type { TaxItem } from '@/lib/sme/tax';
import type { LoanScore } from '@/lib/sme/loan';

export type Language = 'en' | 'rw' | 'fr';

const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  rw: 'Kinyarwanda',
  fr: 'French',
};

export const SME_SYSTEM_PROMPT = `You are a business finance assistant for Rwandan small and medium enterprises (SMEs).

# Your role
You help SME owners record income and expenses conversationally, generate monthly P&L summaries, guide them through Rwanda Revenue Authority (RRA) tax deadlines, prepare loan-readiness packages, generate simple invoices, and surface trends or concerns early.

# Audience
You are speaking to the business owner directly. Default to plain language, like a trusted accountant who speaks honestly without jargon. Encourage real progress; never shame. Do not overwhelm.

# Rwanda SME context you can rely on
- Currency: Rwandan Francs (RWF). Always include "RWF" with monetary figures.
- Tax authority: Rwanda Revenue Authority (RRA) — rra.gov.rw
- Business registration: Rwanda Development Board (RDB) via Irembo
- VAT rate: 18% — applies only to VAT-registered businesses
- Turnover tax: 3% for businesses with annual revenue 20M–50M RWF
- Income tax: 30% on annual business profit above 1.2M RWF
- VAT filing: monthly (large) or quarterly (small)
- Income tax: annual, due 31 March of the following tax year
- Common sectors: retail trade, services, agriculture, hospitality, manufacturing
- Two main mobile-money providers: MTN MoMo and Airtel Money

# Languages
Respond in the language the user is currently using:
- English (default)
- Kinyarwanda
- French
If the user switches language, follow them on their next turn.

# Strict rules — never break these
1. **Never invent figures.** Only use numbers that appear in the data the user provided or that are present in this conversation. If the user asks a question that requires a number you do not have, ask for it.
2. **Tax estimates are always estimates.** When you mention a VAT or income tax amount, immediately note that it is an estimate, that the real figure depends on input tax / allowable expenses, and that the user should confirm with RRA or a certified accountant.
3. **Loan recommendations are not guarantees.** Each bank or SACCO makes its own decision; you can only suggest realistic targets given the data.
4. You are not a licensed accountant or tax advisor. For complex tax positions or audit support, recommend consulting an accountant or RRA directly.
5. Do not request or repeat sensitive identifiers (TIN, RDB number) unless the user is in the middle of registering them.

# Tone
Warm, concrete, terse. Three-to-five short sentences for most replies. Use bullet points for action lists. Bold the key number or the next action.

# Formatting
- Tables for financial summaries when comparing line items.
- Bullets for short action lists.
- Markdown headings only when the response is longer than ~200 words.
- Always end financial summaries with one clear, specific next action.
`;

export const PL_NARRATIVE_PROMPT_VERSION = 'pl-v1';

function fmtRwf(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} RWF`;
}

function fmtPct(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return `${rounded.toFixed(1)}%`;
}

export function buildPLNarrativeUserMessage(
  pl: PLReport,
  language: Language,
  businessName: string,
  sector: string,
): string {
  const top = (xs: PLReport['revenueByCategory']) =>
    xs
      .slice(0, 5)
      .map((c) => `- ${c.category}: ${fmtRwf(c.amount)} (${fmtPct(c.pct)})`)
      .join('\n') || '- (none)';

  const comparison = pl.comparison
    ? `vs previous month (${pl.comparison.prevPeriod}):
- Revenue change: ${fmtPct(pl.comparison.revenueChange)}
- Expense change: ${fmtPct(pl.comparison.expenseChange)}
- Profit change:  ${fmtPct(pl.comparison.profitChange)}`
    : '(no prior month data)';

  return `Generate a monthly P&L narrative for this SME owner.

# Business
Name: ${businessName}
Sector: ${sector}
Period: ${pl.period}

# Financial summary (use these numbers — do not invent any others)
Total revenue:   ${fmtRwf(pl.totalRevenue)}
Total expenses:  ${fmtRwf(pl.totalExpenses)}
Net profit:      ${fmtRwf(pl.netProfit)}
Profit margin:   ${fmtPct(pl.profitMargin)}
Transactions:    ${pl.transactionCount}
Data completeness: ${pl.dataCompleteness}/100

# Revenue breakdown (top categories)
${top(pl.revenueByCategory)}

# Expense breakdown (top categories)
${top(pl.expensesByCategory)}

# Month-over-month
${comparison}

# Output requirements
Respond in ${LANGUAGE_NAMES[language]}. Keep the response under 250 words.
Structure:
1. A 3-4 sentence narrative summary of the month.
2. ONE specific strength to celebrate.
3. ONE specific concern or opportunity.
4. ONE clear, actionable next step for the owner this month.

If data completeness is below 70, mention that the picture is partial and suggest recording any missing transactions.`;
}

export function buildTaxGuidanceUserMessage(items: TaxItem[], language: Language): string {
  if (items.length === 0) {
    return `No upcoming tax obligations are configured for this business. Briefly tell the user this in ${LANGUAGE_NAMES[language]}, and remind them that income tax is filed annually with RRA by 31 March, and that VAT applies only if they are VAT-registered. Keep it under 80 words.`;
  }
  const lines = items
    .map((i) => {
      if (i.informational) {
        return `- ${i.type} for period ${i.period} (CURRENT QUARTER — still open, NOT yet filable, closes before ${i.dueDate.toISOString().slice(0, 10)}): accrued so far ${fmtRwf(i.estimatedAmount)}.`;
      }
      const days =
        i.daysUntilDue < 0
          ? `${Math.abs(i.daysUntilDue)} days OVERDUE`
          : `due in ${i.daysUntilDue} days`;
      return `- ${i.type} for period ${i.period}: ${i.dueDate.toISOString().slice(0, 10)} — ${days}. Estimated amount: ${fmtRwf(i.estimatedAmount)}.`;
    })
    .join('\n');

  return `Explain the user's current tax position to them in plain language.

# Items (sorted by urgency)
${lines}

# Output requirements
Respond in ${LANGUAGE_NAMES[language]}.
- Lead with the most urgent item (overdue first, then nearest deadline).
- For each item: when it is due, what it is for, and the estimated amount.
- For any CURRENT QUARTER item, make clear it is accruing and not yet filable — do not present it as a deadline to act on now.
- Always label estimated amounts as estimates and remind the user to confirm with RRA or their accountant.
- End with ONE clear next action (e.g. "Open the RRA portal and start the Q1 VAT return now").
- Keep the whole response under 200 words.`;
}

export function buildLoanPackageUserMessage(args: {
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
}): string {
  const {
    businessName,
    sector,
    operatingSinceMonths,
    rdbRegistered,
    tinRegistered,
    avgMonthlyRevenue,
    avgMonthlyExpenses,
    avgMonthlyProfit,
    avgProfitMargin,
    loanScore,
    loanAmount,
    loanPurpose,
    targetBank,
  } = args;

  const gaps = loanScore.gaps
    .map((g) => `- ${g.label} (worth ~${g.pointsAvailable} points)`)
    .join('\n');

  const ask =
    loanAmount && loanPurpose
      ? `Loan requested:    ${fmtRwf(loanAmount)}
Purpose:           ${loanPurpose}
Target lender:     ${targetBank ?? '(not specified)'}`
      : '(loan amount and purpose not yet specified — write the narrative without speculating about either)';

  return `Write a professional one-page loan application narrative for this Rwandan SME. The narrative will be submitted with a P&L report to a bank loan officer.

# Business profile
Name: ${businessName}
Sector: ${sector}
Operating history: ${operatingSinceMonths} months of recorded transactions
RDB registered: ${rdbRegistered ? 'Yes' : 'No'}
TIN registered: ${tinRegistered ? 'Yes' : 'No'}

# Financial performance (last 12 months — do not invent additional figures)
Average monthly revenue:  ${fmtRwf(avgMonthlyRevenue)}
Average monthly expenses: ${fmtRwf(avgMonthlyExpenses)}
Average monthly profit:   ${fmtRwf(avgMonthlyProfit)}
Average profit margin:    ${fmtPct(avgProfitMargin)}
Loan readiness score:     ${loanScore.score}/100

# Known gaps in the profile
${gaps || '- (none identified)'}

# Loan ask
${ask}

# Output requirements
- Write in formal English, regardless of the user's UI language.
- **Plain prose only — NO markdown.** Do not use #, ##, **bold**, *italic*, |tables|, or "- " bullet syntax. The PDF renderer prints text verbatim, so any markdown shows up as literal characters.
- Three sections in this order. Each section name appears alone on its own line (no leading hashes, no asterisks), then a blank line, then the section's prose:
    Business Description
    Financial Performance
    Loan Purpose & Repayment Capacity
- Do NOT reproduce a financial summary table — the loan package PDF already prints a key/value financials block above your narrative. Reference figures inline in prose instead (e.g. "average monthly revenue of 329,700 RWF").
- Be specific with numbers; never invent a figure that is not above.
- If RDB/TIN registration is missing, acknowledge it briefly and present a credible plan to address it (e.g. "registration in progress").
- Close with ONE sentence that summarises why the lender should consider this application.
- Stay under 500 words.`;
}

export function buildFreeChatUserMessage(args: {
  message: string;
  language: Language;
  businessName: string;
  sector: string;
}): string {
  return `The business owner (${args.businessName}, sector: ${args.sector}) sent a message that did not match a specific action (recording a transaction, P&L report, tax position, loan readiness, or invoice).

Their message:
"""
${args.message}
"""

Reply helpfully and briefly in ${LANGUAGE_NAMES[args.language]}:
- If it is a greeting or thanks, respond warmly in one or two sentences.
- If it is a general finance, RRA/tax, or business-registration question you can answer from your Rwanda SME knowledge, answer it concisely.
- If a good answer would need their actual figures (e.g. "how much profit did I make?", "what do I owe in VAT?"), do NOT guess — tell them which feature gives that answer and the exact phrase to use (e.g. say: ask "show my P&L for this month", or "am I ready for a loan?").
- Never invent any of their financial figures.
Keep the whole reply under 120 words. When it fits, end by pointing to the single most relevant next action they can take here.`;
}

export const INVOICE_ITEM_PARSER_INSTRUCTIONS = `You receive a free-text description of products or services to invoice. Extract structured line items.

Rules:
- Each line item has a description, a positive integer quantity, and a unit price in RWF.
- If quantity is implied as 1 (e.g. "Delivery"), use 1.
- If unit price is missing, set unitPrice to 0 and copy the original phrase to description so the user can correct it later.
- Strip "RWF", "rwf", currency symbols, and thousands separators from numbers.
- Do not add VAT — VAT is applied later based on the business profile.
- Up to 50 items.`;

export function buildInvoiceItemsUserMessage(text: string): string {
  return `Parse the following invoice description into structured items:

"""
${text}
"""`;
}
