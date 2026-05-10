'use client';

import { useChat } from '@/lib/chat/useChat';
import { ChatWindow } from './ChatWindow';
import { InputBar } from './InputBar';
import { Sidebar } from '@/components/shell/Sidebar';
import { PersonaPanel } from '@/components/persona/PersonaPanel';
import { MobileHeader } from '@/components/persona/MobileHeader';
import { FloatingDock } from '@/components/shell/FloatingDock';
import { HelpFab } from '@/components/shell/HelpFab';
import { NotificationsPanel } from '@/components/notifications/NotificationsPanel';
import type { SubscriptionSummary } from '@/components/nav/SubscriptionBadge';

export function ChatShell({
  language,
  businessName,
  phone,
  subscription,
  persona,
}: {
  language: 'en' | 'rw' | 'fr';
  businessName: string;
  phone: string;
  subscription: SubscriptionSummary;
  persona: { name: string; role: string; initial: string };
}) {
  const {
    messages,
    threads,
    activeThreadId,
    send,
    newThread,
    switchThread,
    deleteThread,
    isStreaming,
  } = useChat({ language });

  return (
    <div className="relative flex h-screen flex-col md:flex-row">
      <Sidebar
        businessName={businessName}
        phone={phone}
        threads={threads}
        activeThreadId={activeThreadId}
        onSwitchThread={(id) => void switchThread(id)}
        onNewThread={newThread}
        onDeleteThread={(id) => void deleteThread(id)}
        isStreaming={isStreaming}
        subscription={subscription}
      />

      <main className="relative flex h-full min-h-0 flex-1 flex-col">
        <MobileHeader name={persona.name} role={persona.role} initial={persona.initial} />
        <NotificationsPanel />
        <ChatWindow messages={messages} isStreaming={isStreaming} />
        <InputBar onSend={send} disabled={isStreaming} />
        <FloatingDock />
      </main>

      <PersonaPanel name={persona.name} role={persona.role} initial={persona.initial} />

      <HelpFab />
    </div>
  );
}
