'use client';

import { useEffect, useRef, useState } from 'react';
import { Brain, Settings2, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { QuickActionsPanel } from './dock/QuickActionsPanel';
import { InsightsPanel } from './dock/InsightsPanel';
import { SettingsPanel } from './dock/SettingsPanel';

type DockKey = 'quick' | 'insights' | 'settings';

const ITEMS: Array<{ key: DockKey; icon: React.ElementType; label: string }> = [
  { key: 'quick', icon: Sparkles, label: 'Quick actions' },
  { key: 'insights', icon: Brain, label: 'Insights' },
  { key: 'settings', icon: Settings2, label: 'Settings' },
];

export function FloatingDock({
  onSendQuickAction,
  isStreaming,
  language,
  businessName,
  phone,
}: {
  onSendQuickAction: (prompt: string) => void;
  isStreaming: boolean;
  language: 'en' | 'rw' | 'fr';
  businessName: string;
  phone: string;
}) {
  const [active, setActive] = useState<DockKey | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click + Esc.
  useEffect(() => {
    if (!active) return;
    const onClick = (e: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) setActive(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(null);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [active]);

  return (
    <div
      ref={containerRef}
      className="pointer-events-auto absolute right-4 top-1/2 z-30 hidden -translate-y-1/2 lg:block"
    >
      <div className="flex items-start gap-3">
        {active && (
          <DockPanel title={titleFor(active)} onClose={() => setActive(null)}>
            {active === 'quick' && (
              <QuickActionsPanel
                disabled={isStreaming}
                onPick={(prompt) => {
                  onSendQuickAction(prompt);
                  setActive(null);
                }}
              />
            )}
            {active === 'insights' && <InsightsPanel />}
            {active === 'settings' && (
              <SettingsPanel
                language={language}
                businessName={businessName}
                phone={phone}
                onClose={() => setActive(null)}
              />
            )}
          </DockPanel>
        )}

        <nav
          aria-label="Workspace tools"
          className="flex flex-col gap-2 rounded-full border border-border/40 bg-surface-soft/80 p-2 ring-soft backdrop-blur"
        >
          {ITEMS.map(({ key, icon: Icon, label }) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => setActive((cur) => (cur === key ? null : key))}
              className={cn(
                'grid h-10 w-10 place-items-center rounded-full transition',
                active === key
                  ? 'bg-bubble-user text-bubble-user-foreground'
                  : 'text-foreground/80 hover:bg-surface-base/60 hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function titleFor(key: DockKey): string {
  switch (key) {
    case 'quick':
      return 'Quick actions';
    case 'insights':
      return 'Insights';
    case 'settings':
      return 'Settings';
  }
}

function DockPanel({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="w-72 rounded-3xl border border-border/40 bg-surface-soft/95 p-4 ring-soft shadow-2xl backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-display text-sm tracking-wide text-foreground">{title}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-7 w-7 place-items-center rounded-full text-foreground/60 transition hover:bg-surface-base/60 hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </div>
  );
}
