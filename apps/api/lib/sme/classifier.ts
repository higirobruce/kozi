import type { Direction, SMECategory } from '@kozi/db';

/**
 * Lightweight keyword classifier for transaction descriptions.
 *
 * The mapping is direction-aware: words like "ubukode" (rent) or "ibicuruzwa"
 * (goods) appear in both income and expense lists with different categories.
 * Match order matters — earlier categories win on tie. Keep specific terms
 * before generic ones (e.g. "loan repayment" before "loan").
 *
 * EN keywords first, RW where common. FR can be added in the same shape.
 */

type Ruleset = Array<[SMECategory, ReadonlyArray<string>]>;

const INCOME_RULES: Ruleset = [
  ['LOAN_RECEIVED', ['loan received', 'received loan', 'borrowed', 'inguzanyo']],
  ['GRANT_RECEIVED', ['grant', 'donation', 'subsidy', 'inkunga']],
  ['RENTAL_INCOME', ['rent received', 'rental income', 'tenant paid', 'ubukode bw']],
  [
    'SERVICE_REVENUE',
    ['service', 'consulting', 'repair', 'installation', 'fee', 'serivisi', 'sigara'],
  ],
  [
    'SALES_REVENUE',
    [
      'sale',
      'sales',
      'sold',
      'revenue',
      'customer paid',
      'order',
      'goods sold',
      'ibicuruzwa',
      'ibyaguzwe',
      'shop sale',
    ],
  ],
];

const EXPENSE_RULES: Ruleset = [
  ['LOAN_REPAYMENT', ['loan repayment', 'paid back loan', 'installment', 'kwishyura inguzanyo']],
  // Payroll terms win over the generic "tax" keyword below — otherwise
  // "paid employees, tax inclusive" mis-classifies as TAX_PAYMENT.
  [
    'STAFF_WAGES',
    ['salary', 'salaries', 'wages', 'staff', 'employee', 'payroll', 'abakozi', 'umushahara'],
  ],
  ['TAX_PAYMENT', ['tax payment', 'pay tax', 'paid tax', 'vat', 'rra', 'withholding', 'paye', 'imisoro', 'umusoro']],
  [
    'MOBILE_MONEY_FEES',
    ['momo fee', 'mobile money fee', 'transaction fee', 'mtn fee', 'airtel fee'],
  ],
  ['UTILITIES', ['electricity', 'water bill', 'internet', 'wifi', 'amashanyarazi', 'amazi']],
  ['RENT', ['shop rent', 'office rent', 'rent paid', 'ubukode', 'premises']],
  [
    'TRANSPORT',
    ['transport', 'fuel', 'petrol', 'diesel', 'taxi', 'moto', 'bus fare', 'gutwara'],
  ],
  ['MARKETING', ['marketing', 'advert', 'ads', 'promotion', 'billboard', 'flyer', 'sticker']],
  [
    'EQUIPMENT',
    ['equipment', 'machine', 'tool', 'computer', 'laptop', 'oven', 'fridge', 'phone'],
  ],
  [
    'RAW_MATERIALS',
    ['raw material', 'supplies', 'cement', 'flour', 'fabric', 'sugar', 'ingredients'],
  ],
  [
    'STOCK_PURCHASE',
    [
      'stock',
      'inventory',
      'restock',
      'goods bought',
      'goods purchase',
      'ibicuruzwa',
      'wholesale',
    ],
  ],
];

function normalizeText(s: string): string {
  return s.toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
}

function matchRules(text: string, rules: Ruleset): SMECategory | null {
  for (const [category, keywords] of rules) {
    if (keywords.some((k) => text.includes(k))) return category;
  }
  return null;
}

/**
 * Suggests an `SMECategory` for a free-text description.
 * Returns `null` when no keyword matched — the caller should fall back to
 * `OTHER_INCOME` or `OTHER_EXPENSE` based on direction.
 */
export function suggestCategory(
  description: string | null | undefined,
  direction: Direction,
): SMECategory | null {
  if (!description) return null;
  const text = normalizeText(description);
  if (!text) return null;
  return direction === 'INBOUND'
    ? matchRules(text, INCOME_RULES)
    : matchRules(text, EXPENSE_RULES);
}

export function defaultCategory(direction: Direction): SMECategory {
  return direction === 'INBOUND' ? 'OTHER_INCOME' : 'OTHER_EXPENSE';
}

export function resolveCategory(
  description: string | null | undefined,
  direction: Direction,
  override?: SMECategory | null,
): SMECategory {
  if (override) return override;
  return suggestCategory(description, direction) ?? defaultCategory(direction);
}
