'use client';

import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { ClipboardList, LogOut, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BrandMark } from '@/components/shell/BrandMark';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: ShieldCheck, exact: true },
  { href: '/admin/businesses', label: 'Businesses', icon: Users },
  { href: '/admin/upgrades', label: 'Upgrades', icon: Sparkles },
  { href: '/admin/audit', label: 'Audit log', icon: ClipboardList },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname() ?? '';
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    setSigningOut(true);
    try {
      await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    } finally {
      router.push('/admin/login');
      router.refresh();
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 px-4 py-3 md:px-8">
        <Link href="/admin" className="inline-flex items-center gap-2">
          <BrandMark subtitle="admin" />
        </Link>
        <nav className="flex flex-wrap items-center gap-1">
          {NAV.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? path === href : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition',
                  active
                    ? 'border-foreground/30 bg-bubble-user text-bubble-user-foreground'
                    : 'border-border/40 bg-surface-soft/40 text-foreground/70 hover:bg-surface-soft hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={logout}
            disabled={signingOut}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex items-center gap-1.5 rounded-full border border-border/40 bg-surface-soft/40 px-3 py-1.5 text-xs text-muted-foreground transition hover:bg-surface-soft hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? 'Out…' : 'Sign out'}
          </button>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
