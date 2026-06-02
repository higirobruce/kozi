'use client';

import { useEffect, useRef } from 'react';
import { MessageBubble } from './MessageBubble';
import type { ChatMessage } from '@/lib/chat/types';

export function ChatWindow({
  messages,
  isStreaming,
  onAction,
}: {
  messages: ChatMessage[];
  isStreaming: boolean;
  onAction?: (text: string) => void;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-8 md:px-10">
      {messages.length === 0 ? (
        <div className="m-auto max-w-md text-center text-sm text-muted-foreground">
          <p className="mb-2 font-display text-xl text-foreground">Tell me about your day.</p>
          <p className="text-balance">
            Try <em>“I received 50,000 from a customer today”</em>, <em>“Show me last month’s
            P&amp;L”</em>, or <em>“Am I ready for a bank loan?”</em>
          </p>
        </div>
      ) : (
        messages.map((m, i) => (
          <MessageBubble
            key={m.id}
            message={m}
            // Only the latest message owns the live pending action, so confirm
            // buttons appear there alone — never on scrolled-back history.
            onAction={i === messages.length - 1 ? onAction : undefined}
            actionsDisabled={isStreaming}
          />
        ))
      )}
      <div ref={bottomRef} />
    </div>
  );
}
