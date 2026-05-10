'use client';

import { useChat } from '@/lib/chat/useChat';
import { ChatWindow } from './ChatWindow';
import { InputBar } from './InputBar';
import { NotificationsPanel } from '@/components/notifications/NotificationsPanel';

export function ChatShell({ language }: { language: 'en' | 'rw' | 'fr' }) {
  const { messages, send, isStreaming } = useChat({ language });

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <NotificationsPanel />
      <ChatWindow messages={messages} isStreaming={isStreaming} />
      <InputBar onSend={send} disabled={isStreaming} />
    </div>
  );
}
