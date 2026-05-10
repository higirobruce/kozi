'use client';

import { useCallback, useRef, useState } from 'react';
import type { ChatMessage, SSEEvent } from './types';

let messageCounter = 0;
const newId = () => `msg-${Date.now()}-${++messageCounter}`;

export type UseChatReturn = {
  messages: ChatMessage[];
  send: (text: string) => Promise<void>;
  isStreaming: boolean;
  appendAgentMessage: (msg: Pick<ChatMessage, 'text' | 'cards'>) => void;
  reset: () => void;
};

/**
 * Client-side chat hook. POSTs to /api/sme/chat and parses the SSE stream
 * into events. Each turn appends one user message and one agent message;
 * the agent message accumulates text + cards as events arrive.
 */
export function useChat(opts: { language?: 'en' | 'rw' | 'fr' } = {}): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const inFlight = useRef(false);

  const appendAgentMessage = useCallback(
    (msg: Pick<ChatMessage, 'text' | 'cards'>) => {
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'agent', text: msg.text, cards: msg.cards, status: 'done' },
      ]);
    },
    [],
  );

  const reset = useCallback(() => {
    setMessages([]);
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (!text.trim() || inFlight.current) return;
      inFlight.current = true;
      setIsStreaming(true);

      const userMsg: ChatMessage = {
        id: newId(),
        role: 'user',
        text: text.trim(),
        cards: [],
        status: 'done',
      };
      const agentMsgId = newId();
      const agentMsg: ChatMessage = {
        id: agentMsgId,
        role: 'agent',
        text: '',
        cards: [],
        status: 'streaming',
      };
      setMessages((prev) => [...prev, userMsg, agentMsg]);

      const updateAgent = (mut: (m: ChatMessage) => ChatMessage) => {
        setMessages((prev) => prev.map((m) => (m.id === agentMsgId ? mut(m) : m)));
      };

      try {
        const res = await fetch('/api/sme/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text.trim(), language: opts.language }),
          credentials: 'same-origin',
        });

        if (!res.ok || !res.body) {
          const body = await res.text().catch(() => '');
          updateAgent((m) => ({
            ...m,
            status: 'error',
            errorMessage: body || `Request failed with status ${res.status}`,
          }));
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            const line = block.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            const json = line.slice(6).trim();
            if (!json) continue;
            try {
              const event = JSON.parse(json) as SSEEvent;
              applyEvent(event, updateAgent);
            } catch {
              // ignore malformed event
            }
          }
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Network error';
        updateAgent((m) => ({ ...m, status: 'error', errorMessage: detail }));
      } finally {
        inFlight.current = false;
        setIsStreaming(false);
        updateAgent((m) => (m.status === 'streaming' ? { ...m, status: 'done' } : m));
      }
    },
    [opts.language],
  );

  return { messages, send, isStreaming, appendAgentMessage, reset };
}

function applyEvent(event: SSEEvent, updateAgent: (mut: (m: ChatMessage) => ChatMessage) => void) {
  switch (event.type) {
    case 'text':
      updateAgent((m) => ({ ...m, text: m.text ? `${m.text}\n\n${event.text}` : event.text }));
      break;
    case 'card':
      updateAgent((m) => ({
        ...m,
        cards: [...m.cards, { kind: event.card, data: event.data }],
      }));
      break;
    case 'usage':
      updateAgent((m) => ({
        ...m,
        usage: {
          inputTokens: event.inputTokens,
          outputTokens: event.outputTokens,
          cacheRead: event.cacheRead,
        },
      }));
      break;
    case 'error':
      updateAgent((m) => ({ ...m, status: 'error', errorMessage: event.error }));
      break;
    case 'done':
      updateAgent((m) => (m.status === 'streaming' ? { ...m, status: 'done' } : m));
      break;
    case 'state':
      // Server-side state is informational for now; UI doesn't need to mirror it.
      break;
  }
}
