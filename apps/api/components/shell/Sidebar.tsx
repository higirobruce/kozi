'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, LogOut, MessageSquare, Plus, Receipt, Trash2, Wallet, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { BrandMark } from './BrandMark';
import { SubscriptionBadge, type SubscriptionSummary } from '@/components/nav/SubscriptionBadge';
import type { ThreadSummary } from '@/lib/chat/types';

export function Sidebar({
  businessName,
  phone,
  threads,
  activeThreadId,
  onSwitchThread,
  onNewThread,
  onDeleteThread,
  isStreaming,
  subscription,
}: {
  businessName: string;
  phone: string;
  threads: ThreadSummary[];
  activeThreadId: string | null;
  onSwitchThread: (id: string) => void;
  onNewThread: () => void;
  onDeleteThread: (id: string) => void;
  isStreaming: boolean;
  subscription: SubscriptionSummary;
}) {
  const router = useRouter();
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    fetch('/api/sme/notifications', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: unknown[] }) => setUnreadNotifs(d.items?.length ?? 0))
      .catch(() => setUnreadNotifs(0));
  }, []);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore — even if the request fails, the client should land on /login
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <aside className="hidden w-64 shrink-0 flex-col px-5 py-6 md:flex">
      <div className="mb-6 flex items-start justify-between gap-2">
        <BrandMark />
      </div>

      <Button
        onClick={onNewThread}
        disabled={isStreaming}
        className="rounded-full bg-bubble-user text-bubble-user-foreground hover:bg-bubble-user/90"
        size="lg"
      >
        <Plus className="mr-2 h-4 w-4" /> New chat
      </Button>

      <p className="mt-4 px-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        Recent
      </p>

      <nav className="mt-1 flex-1 space-y-0.5 overflow-y-auto pr-1">
        {threads.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            Your conversations will appear here.
          </p>
        ) : (
          threads.map((t) => (
            <ThreadRow
              key={t.id}
              thread={t}
              active={t.id === activeThreadId}
              onSwitch={() => onSwitchThread(t.id)}
              onDelete={() => onDeleteThread(t.id)}
            />
          ))
        )}
      </nav>

      <div className="mt-4 space-y-3 border-t border-border/40 pt-4">
        <Link
          href="/sme/invoices"
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-muted-foreground transition hover:bg-surface-soft/50 hover:text-foreground"
        >
          <Receipt className="h-3.5 w-3.5 opacity-70" />
          Invoices
        </Link>

        <div className="flex items-center gap-2 text-xs">
          <StatPill icon={Wallet} value={subscription.transactionsThisMonth} label="txns this month" />
          <StatPill icon={Zap} value={subscription.freeLimitRemaining} label="free left" />
          <StatPill icon={Bell} value={unreadNotifs} label="alerts" />
        </div>

        <SubscriptionBadge subscription={subscription} />

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] text-muted-foreground" title={businessName}>
              {businessName}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">{phone}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            aria-label="Sign out"
            title="Sign out"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-surface-soft/60 hover:text-foreground disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}

function ThreadRow({
  thread,
  active,
  onSwitch,
  onDelete,
}: {
  thread: ThreadSummary;
  active: boolean;
  onSwitch: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={cn(
        'group flex items-center gap-2 rounded-lg px-2 py-2 text-sm transition',
        active ? 'bg-surface-soft/70 text-foreground' : 'text-muted-foreground hover:bg-surface-soft/40 hover:text-foreground',
      )}
    >
      <button
        type="button"
        onClick={onSwitch}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        title={thread.title}
      >
        <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
        <span className="truncate">{thread.title}</span>
      </button>
      <button
        type="button"
        aria-label="Delete thread"
        onClick={(e) => {
          e.stopPropagation();
          if (confirm('Delete this conversation?')) onDelete();
        }}
        className="opacity-0 transition group-hover:opacity-100"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function StatPill({
  icon: Icon,
  value,
  label,
}: {
  icon: React.ElementType;
  value: number;
  label: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-border/40 bg-surface-soft/40 px-2 py-1 text-[10px] tabular-nums text-muted-foreground"
      title={label}
    >
      <Icon className="h-3 w-3" />
      {value}
    </span>
  );
}
