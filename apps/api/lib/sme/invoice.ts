import { Prisma, prisma } from '@kozi/db';

const VAT_RATE = 0.18;

export type InvoiceItemInput = {
  description: string;
  qty: number;
  unitPrice: number;
};

export type InvoiceItem = InvoiceItemInput & { total: number };

export type InvoiceTotals = {
  items: InvoiceItem[];
  subtotal: number;
  vatAmount: number;
  total: number;
  vatRate: number;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Pure totals computation. VAT is added only when the business is
 * VAT-registered — otherwise vatAmount is 0 and total === subtotal.
 */
export function computeTotals(items: InvoiceItemInput[], vatRegistered: boolean): InvoiceTotals {
  const lines = items.map((it) => ({
    description: it.description,
    qty: it.qty,
    unitPrice: round2(it.unitPrice),
    total: round2(it.qty * it.unitPrice),
  }));
  const subtotal = round2(lines.reduce((s, l) => s + l.total, 0));
  const vatAmount = vatRegistered ? round2(subtotal * VAT_RATE) : 0;
  const total = round2(subtotal + vatAmount);
  return { items: lines, subtotal, vatAmount, total, vatRate: vatRegistered ? VAT_RATE : 0 };
}

/**
 * Format a sequential invoice number as `INV-{year}-{4-digit seq}`.
 * The sequence is left-padded; once it overflows 4 digits the prefix
 * widens automatically (still parseable by the same regex).
 */
export function formatInvoiceNumber(year: number, seq: number): string {
  const padded = String(seq).padStart(4, '0');
  return `INV-${year}-${padded}`;
}

const INVOICE_NUM_RE = /^INV-(\d{4})-(\d+)$/;

export function parseInvoiceNumber(num: string): { year: number; seq: number } | null {
  const m = INVOICE_NUM_RE.exec(num);
  if (!m) return null;
  return { year: Number(m[1]), seq: Number(m[2]) };
}

/** Returns the next invoice number for this business + year. */
async function nextInvoiceNumber(businessId: string, year: number): Promise<string> {
  const last = await prisma.invoice.findFirst({
    where: { businessId, invoiceNumber: { startsWith: `INV-${year}-` } },
    orderBy: { invoiceNumber: 'desc' },
    select: { invoiceNumber: true },
  });
  const nextSeq = last ? (parseInvoiceNumber(last.invoiceNumber)?.seq ?? 0) + 1 : 1;
  return formatInvoiceNumber(year, nextSeq);
}

export type CreateInvoiceInput = {
  businessId: string;
  vatRegistered: boolean;
  customerName: string;
  customerPhone?: string | null;
  items: InvoiceItemInput[];
  dueAt?: Date | null;
};

export async function createInvoice(input: CreateInvoiceInput) {
  if (input.items.length === 0) {
    throw new Error('At least one invoice item is required');
  }
  const totals = computeTotals(input.items, input.vatRegistered);
  const year = new Date().getUTCFullYear();

  // Retry up to 3 times on @@unique([businessId, invoiceNumber]) collision.
  for (let attempt = 0; attempt < 3; attempt++) {
    const invoiceNumber = await nextInvoiceNumber(input.businessId, year);
    try {
      return await prisma.invoice.create({
        data: {
          businessId: input.businessId,
          invoiceNumber,
          customerName: input.customerName,
          customerPhone: input.customerPhone ?? null,
          items: totals.items as unknown as Prisma.InputJsonValue,
          subtotal: new Prisma.Decimal(totals.subtotal),
          vatAmount: new Prisma.Decimal(totals.vatAmount),
          total: new Prisma.Decimal(totals.total),
          dueAt: input.dueAt ?? null,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002' &&
        attempt < 2
      ) {
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed to allocate a unique invoice number after 3 attempts');
}
