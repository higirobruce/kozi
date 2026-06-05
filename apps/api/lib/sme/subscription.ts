import { NextResponse } from 'next/server';
import { Prisma, prisma, type SubscriptionStatus, type SubscriptionTier } from '@kozi/db';

const FREE_TXN_LIMIT_PER_MONTH = 50;
const GRACE_DAYS = 3;

export type EffectiveSubscription = {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  isPremium: boolean;
  inGrace: boolean;
  expiresAt: Date | null;
  startedAt: Date;
  transactionsThisMonth: number;
  freeLimitRemaining: number;
};

/** Reads subscription state and current-month transaction count for a business. */
export async function getEffectiveSubscription(businessId: string): Promise<EffectiveSubscription> {
  const sub = await prisma.subscription.findUnique({ where: { businessId } });

  const now = new Date();
  let tier: SubscriptionTier = 'FREE';
  let status: SubscriptionStatus = 'ACTIVE';
  let expiresAt: Date | null = null;
  let startedAt = now;
  let inGrace = false;

  if (sub) {
    tier = sub.tier;
    status = sub.status;
    expiresAt = sub.expiresAt;
    startedAt = sub.startedAt;

    if (sub.tier === 'PREMIUM' && sub.expiresAt) {
      const msSinceExpiry = now.getTime() - sub.expiresAt.getTime();
      if (msSinceExpiry > 0) {
        const daysSinceExpiry = msSinceExpiry / (1000 * 60 * 60 * 24);
        if (daysSinceExpiry <= GRACE_DAYS) {
          inGrace = true;
          status = 'GRACE';
        } else {
          status = 'EXPIRED';
          tier = 'FREE';
        }
      }
    }
  }

  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  const transactionsThisMonth = await prisma.businessTransaction.count({
    where: {
      businessId,
      deletedAt: null,
      occurredAt: { gte: monthStart, lte: monthEnd },
    },
  });

  const isPremium = tier === 'PREMIUM' || inGrace;

  return {
    tier,
    status,
    isPremium,
    inGrace,
    expiresAt,
    startedAt,
    transactionsThisMonth,
    freeLimitRemaining: Math.max(0, FREE_TXN_LIMIT_PER_MONTH - transactionsThisMonth),
  };
}

export type GateName = 'PDF_DOWNLOAD' | 'LOAN_PACKAGE' | 'TRANSACTION_LIMIT' | 'INVOICE_LIMIT';

const GATE_DESCRIPTIONS: Record<GateName, string> = {
  PDF_DOWNLOAD: 'Downloading PDF reports is a Premium feature.',
  LOAN_PACKAGE: 'Generating loan packages is a Premium feature.',
  TRANSACTION_LIMIT: `The Free tier allows ${FREE_TXN_LIMIT_PER_MONTH} transactions per month.`,
  INVOICE_LIMIT: `The Free tier allows ${FREE_TXN_LIMIT_PER_MONTH} invoices per month.`,
};

/**
 * Returns a 402 Payment Required if the caller is on FREE and the gate
 * isn't allowed. The response body explains the gate and points at the
 * upgrade endpoint.
 */
export function gateResponse(gate: GateName): Response {
  return NextResponse.json(
    {
      error: 'PREMIUM_REQUIRED',
      gate,
      reason: GATE_DESCRIPTIONS[gate],
      upgradeUrl: '/api/sme/subscription/upgrade',
      monthlyPriceRwf: 5_000,
    },
    { status: 402 },
  );
}

export async function checkPremiumGate(args: {
  businessId: string;
  gate: GateName;
}): Promise<{ ok: true; sub: EffectiveSubscription } | { ok: false; response: Response }> {
  const sub = await getEffectiveSubscription(args.businessId);

  if (args.gate === 'PDF_DOWNLOAD' || args.gate === 'LOAN_PACKAGE') {
    if (!sub.isPremium) return { ok: false, response: gateResponse(args.gate) };
    return { ok: true, sub };
  }

  // TRANSACTION_LIMIT / INVOICE_LIMIT — premium = unlimited; free has the cap.
  if (sub.isPremium) return { ok: true, sub };
  if (sub.freeLimitRemaining > 0) return { ok: true, sub };
  return { ok: false, response: gateResponse(args.gate) };
}

/** Used by the manual-activation admin endpoint and the MoMo webhook stub. */
export async function activatePremium(args: {
  businessId: string;
  paymentRef?: string | null;
  paymentMethod?: 'MOMO' | 'CASH' | 'BANK' | 'CHEQUE' | null;
  monthsPaid?: number;
}): Promise<EffectiveSubscription> {
  const months = args.monthsPaid ?? 1;
  const now = new Date();
  const newExpiry = new Date(now);
  newExpiry.setUTCMonth(newExpiry.getUTCMonth() + months);

  const data = {
    tier: 'PREMIUM' as const,
    status: 'ACTIVE' as const,
    expiresAt: newExpiry,
    paymentMethod: args.paymentMethod ?? null,
    lastPaymentAt: now,
    lastPaymentRef: args.paymentRef ?? null,
  };

  await prisma.subscription.upsert({
    where: { businessId: args.businessId },
    create: { businessId: args.businessId, ...data, startedAt: now },
    update: data,
  });

  return getEffectiveSubscription(args.businessId);
}

export const SUBSCRIPTION_CONSTANTS = {
  FREE_TXN_LIMIT_PER_MONTH,
  GRACE_DAYS,
  MONTHLY_PRICE_RWF: 5_000,
};

export function isPrismaUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}
