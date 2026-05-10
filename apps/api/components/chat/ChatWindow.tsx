'use client';

import { useEffect, useRef } from 'react';
import { MessageBubble } from './MessageBubble';
import type { ChatMessage } from '@/lib/chat/types';

export function ChatWindow({
  messages,
  isStreaming,
}: {
  messages: ChatMessage[];
  isStreaming: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-6 md:px-8">
      {messages.length === 0 ? (
        <div className="m-auto max-w-md text-center text-sm text-muted-foreground">
          <p className="mb-2 text-base font-medium text-foreground">
            Welcome — what would you like to do?
          </p>
          <p>
            Try: <em>“I received 50,000 from a customer today”</em>, <em>“Show me last
            month’s P&amp;L”</em>, or <em>“Am I ready for a bank loan?”</em>
          </p>
        </div>
      ) : (
        messages.map((m) => <MessageBubble key={m.id} message={m} />)
      )}
      <div ref={bottomRef} />
    </div>
  );
}
