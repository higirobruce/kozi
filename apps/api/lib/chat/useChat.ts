'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  PersistedMessage,
  SSEEvent,
  ThreadSummary,
  CardKind,
} from './types';

let messageCounter = 0;
const newId = () => `msg-${Date.now()}-${++messageCounter}`;

export type UseChatReturn = {
  messages: ChatMessage[];
  threads: ThreadSummary[];
  activeThreadId: string | null;
  send: (text: string) => Promise<void>;
  newThread: () => void;
  switchThread: (id: string) => Promise<void>;
  deleteThread: (id: string) => Promise<void>;
  isStreaming: boolean;
  isLoadingThread: boolean;
};

const ROLE_TO_CHAT: Record<PersistedMessage['role'], ChatMessage['role']> = {
  USER: 'user',
  AGENT: 'agent',
};

export function useChat(opts: { language?: 'en' | 'rw' | 'fr' } = {}): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const inFlight = useRef(false);

  const refreshThreads = useCallback(async () => {
    try {
      const res = await fetch('/api/sme/threads', { credentials: 'same-origin' });
      if (!res.ok) return;
      const json = (await res.json()) as { items: ThreadSummary[] };
      setThreads(json.items ?? []);
    } catch {
      // ignore
    }
  }, []);

  const loadThread = useCallback(async (id: string) => {
    setIsLoadingThread(true);
    try {
      const res = await fetch(`/api/sme/threads/${id}`, { credentials: 'same-origin' });
      if (!res.ok) return;
      const json = (await res.json()) as { messages: PersistedMessage[] };
      setMessages(
        (json.messages ?? []).map((m) => ({
          id: m.id,
          role: ROLE_TO_CHAT[m.role],
          text: m.text,
          cards: (m.cards ?? []) as Array<{ kind: CardKind; data: unknown }>,
          status: 'done',
          usage: m.usage ?? undefined,
        })),
      );
      setActiveThreadId(id);
    } finally {
      setIsLoadingThread(false);
    }
  }, []);

  // Initial load: fetch thread list, open the most recent thread (if any).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/sme/threads', { credentials: 'same-origin' });
        if (!res.ok) return;
        const json = (await res.json()) as { items: ThreadSummary[] };
        if (cancelled) return;
        setThreads(json.items ?? []);
        if (json.items?.[0]) {
          await loadThread(json.items[0].id);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadThread]);

  const switchThread = useCallback(
    async (id: string) => {
      await loadThread(id);
    },
    [loadThread],
  );

  const newThread = useCallback(() => {
    setActiveThreadId(null);
    setMessages([]);
  }, []);

  const deleteThreadCb = useCallback(
    async (id: string) => {
      await fetch(`/api/sme/threads/${id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadId === id) {
        setActiveThreadId(null);
        setMessages([]);
      }
    },
    [activeThreadId],
  );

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

      let resolvedThreadId = activeThreadId;

      try {
        const res = await fetch('/api/sme/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text.trim(),
            language: opts.language,
            // Omit threadId when there's no active thread — server creates one.
            ...(activeThreadId ? { threadId: activeThreadId } : {}),
          }),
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
              if (event.type === 'thread') {
                resolvedThreadId = event.threadId;
                if (resolvedThreadId !== activeThreadId) {
                  setActiveThreadId(resolvedThreadId);
                }
                continue;
              }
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
        if (resolvedThreadId) {
          // Refresh threads so the newly-titled thread bubbles to the top.
          void refreshThreads();
        }
      }
    },
    [activeThreadId, opts.language, refreshThreads],
  );

  return {
    messages,
    threads,
    activeThreadId,
    send,
    newThread,
    switchThread,
    deleteThread: deleteThreadCb,
    isStreaming,
    isLoadingThread,
  };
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
    case 'thread':
      // thread is handled in the outer parser; state is informational for now.
      break;
  }
}
