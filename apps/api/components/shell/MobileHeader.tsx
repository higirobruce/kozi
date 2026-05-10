'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { BrandMark } from './BrandMark';

export function MobileHeader() {
  const router = useRouter();

  async function logout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    }).catch(() => {});
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="flex items-center justify-between border-b border-border/40 px-4 py-3 md:hidden">
      <BrandMark />
      <button
        type="button"
        onClick={logout}
        aria-label="Sign out"
        className="grid h-9 w-9 place-items-center rounded-full bg-surface-soft/70 text-foreground/80 ring-soft transition hover:text-foreground"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </header>
  );
}
