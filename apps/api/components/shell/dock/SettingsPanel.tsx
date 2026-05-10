'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';

const LANGUAGES: Array<{ value: 'en' | 'rw' | 'fr'; label: string; flag: string }> = [
  { value: 'en', label: 'English', flag: 'EN' },
  { value: 'rw', label: 'Kinyarwanda', flag: 'RW' },
  { value: 'fr', label: 'Français', flag: 'FR' },
];

export function SettingsPanel({
  language,
  businessName,
  phone,
  onClose,
}: {
  language: 'en' | 'rw' | 'fr';
  businessName: string;
  phone: string;
  onClose?: () => void;
}) {
  const router = useRouter();
  const [active, setActive] = useState(language);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function pickLanguage(lang: 'en' | 'rw' | 'fr') {
    if (lang === active || saving) return;
    setActive(lang);
    setSaving(true);
    try {
      await fetch('/api/sme/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ language: lang }),
      });
      // Re-render the page so new chat turns pick up the language.
      router.refresh();
    } catch {
      // ignore — local state already shifted
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    } finally {
      onClose?.();
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Account</h3>
        <p className="mt-1 truncate text-sm font-medium" title={businessName}>
          {businessName}
        </p>
        <p className="text-[11px] text-muted-foreground">{phone}</p>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Language
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {LANGUAGES.map((l) => (
            <button
              key={l.value}
              type="button"
              disabled={saving}
              onClick={() => pickLanguage(l.value)}
              className={cn(
                'rounded-xl border px-2 py-2 text-center text-xs transition disabled:cursor-not-allowed disabled:opacity-60',
                active === l.value
                  ? 'border-foreground/30 bg-bubble-user text-bubble-user-foreground'
                  : 'border-border/40 bg-surface-base/40 text-foreground/75 hover:bg-surface-base/60',
              )}
            >
              <span className="block text-[10px] tracking-widest opacity-70">{l.flag}</span>
              <span className="block text-xs">{l.label}</span>
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive-foreground transition hover:bg-destructive/20 disabled:opacity-60"
      >
        <LogOut className="h-4 w-4" />
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  );
}
