/** SSE helpers for the chat endpoint. */

const encoder = new TextEncoder();

export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'card'; card: string; data: unknown }
  | { type: 'state'; pending: string | null }
  | { type: 'usage'; inputTokens: number; outputTokens: number; cacheRead?: number }
  | { type: 'thread'; threadId: string }
  | { type: 'error'; error: string; detail?: unknown }
  | { type: 'done' };

export function encodeEvent(event: ChatEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

export function sseHeaders() {
  return {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  };
}
