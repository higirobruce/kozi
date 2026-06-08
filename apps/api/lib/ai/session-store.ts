import { redis } from '@/lib/redis';

const TTL_SECONDS = 60 * 60 * 24; // 24h sliding window

/**
 * Conversation state stored in Redis. Keep this small — anything large should
 * live in Postgres and be referenced by id.
 */
export type ConvState = {
  pending?: PendingAction | null;
  language?: 'en' | 'rw' | 'fr';
  lastActiveAt: number; // ms epoch
};

export type PendingTransaction = {
  direction: 'INBOUND' | 'OUTBOUND';
  amount: number;
  paymentMethod: 'MOMO' | 'CASH' | 'BANK' | 'CHEQUE';
  description?: string;
  counterparty?: string;
};

export type PendingAction =
  | {
      // One or more transactions awaiting a single yes/no confirmation.
      kind: 'CONFIRM_TRANSACTIONS';
      transactions: PendingTransaction[];
    }
  | {
      kind: 'CONFIRM_INVOICE';
      customerName: string;
      items: Array<{ description: string; qty: number; unitPrice: number }>;
    }
  | {
      // A tax declaration awaiting a single yes/no confirmation before filing to RRA.
      kind: 'CONFIRM_TAX_FILING';
      taxType: 'VAT' | 'INCOME_TAX';
      period: string;
      amount: number;
    };

function key(userId: string) {
  return `chat:state:${userId}`;
}

export async function getConvState(userId: string): Promise<ConvState> {
  const raw = await redis.get(key(userId));
  if (!raw) return { lastActiveAt: Date.now() };
  try {
    const parsed = JSON.parse(raw) as ConvState;
    return parsed;
  } catch {
    return { lastActiveAt: Date.now() };
  }
}

export async function setConvState(userId: string, state: ConvState): Promise<void> {
  await redis.set(
    key(userId),
    JSON.stringify({ ...state, lastActiveAt: Date.now() }),
    'EX',
    TTL_SECONDS,
  );
}

export async function clearPending(userId: string): Promise<void> {
  const state = await getConvState(userId);
  state.pending = null;
  await setConvState(userId, state);
}
