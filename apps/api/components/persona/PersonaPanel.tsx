'use client';

import { PersonaAvatar } from './PersonaAvatar';

/**
 * Right-rail persona panel — visible on lg+ screens only. The chat shell's
 * Sidebar carries navigation; this is purely a brand / persona surface.
 */
export function PersonaPanel({
  name,
  role,
  initial,
}: {
  name: string;
  role: string;
  initial: string;
}) {
  return (
    <aside className="hidden w-64 shrink-0 flex-col items-center justify-center gap-4 px-6 py-8 lg:flex">
      <PersonaAvatar initial={initial} size="xl" className="glow-halo" />
      <div className="text-center">
        <p className="font-display text-2xl tracking-wide text-foreground">{name}</p>
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{role}</p>
      </div>
    </aside>
  );
}
