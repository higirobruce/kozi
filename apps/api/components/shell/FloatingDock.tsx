'use client';

import { Brain, Settings2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

const ITEMS: Array<{ icon: React.ElementType; label: string; href?: string }> = [
  { icon: Sparkles, label: 'Quick actions', href: '#quick-actions' },
  { icon: Brain, label: 'Insights', href: '#insights' },
  { icon: Settings2, label: 'Settings', href: '#settings' },
];

export function FloatingDock() {
  return (
    <nav
      aria-label="Workspace tools"
      className={cn(
        'pointer-events-auto absolute right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-2',
        'rounded-full border border-border/40 bg-surface-soft/80 p-2 ring-soft backdrop-blur',
        'lg:flex',
      )}
    >
      {ITEMS.map(({ icon: Icon, label, href }) => (
        <a
          key={label}
          href={href}
          aria-label={label}
          title={label}
          className="grid h-10 w-10 place-items-center rounded-full text-foreground/80 transition hover:bg-surface-base/60 hover:text-foreground"
        >
          <Icon className="h-4 w-4" />
        </a>
      ))}
    </nav>
  );
}
