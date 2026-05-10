'use client';

import { PersonaAvatar } from './PersonaAvatar';

export function MobileHeader({
  name,
  role,
  initial,
}: {
  name: string;
  role: string;
  initial: string;
}) {
  return (
    <header className="flex items-center gap-3 border-b border-border/40 px-4 py-3 md:hidden">
      <PersonaAvatar initial={initial} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-[10px] uppercase tracking-widest text-muted-foreground">
          {role}
        </p>
      </div>
    </header>
  );
}
