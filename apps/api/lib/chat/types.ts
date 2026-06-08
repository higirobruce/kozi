export type CardKind =
  | 'PL'
  | 'TAX'
  | 'LOAN'
  | 'CONFIRM_TXN'
  | 'TXN_SAVED'
  | 'INVOICE_PREVIEW'
  | 'INVOICE_SAVED'
  | 'CONFIRM_TAX_FILING'
  | 'TAX_FILED';

export type ChatCard = { kind: CardKind; data: unknown };

export type ChatRole = 'user' | 'agent';

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  cards: ChatCard[];
  status?: 'streaming' | 'done' | 'error';
  errorMessage?: string;
  usage?: { inputTokens: number; outputTokens: number; cacheRead?: number };
};

export type SSEEvent =
  | { type: 'text'; text: string }
  | { type: 'card'; card: CardKind; data: unknown }
  | { type: 'state'; pending: string | null }
  | { type: 'usage'; inputTokens: number; outputTokens: number; cacheRead?: number }
  | { type: 'thread'; threadId: string }
  | { type: 'error'; error: string; detail?: unknown }
  | { type: 'done' };

export type ThreadSummary = {
  id: string;
  title: string;
  lastMessageAt: string;
  createdAt: string;
};

export type PersistedMessage = {
  id: string;
  role: 'USER' | 'AGENT';
  text: string;
  cards: Array<{ kind: CardKind; data: unknown }> | null;
  usage: { inputTokens: number; outputTokens: number; cacheRead?: number } | null;
  createdAt: string;
};
