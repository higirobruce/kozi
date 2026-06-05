'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { fmtDate } from '@/lib/format';

type Upgrade = {
  id: string;
  requestedAt: string;
  detail: { referenceId?: string; status?: string; amountRwf?: number } | null;
  user: {
    id: string;
    phone: string;
    business: { id: string; name: string; sector: string; currentTier: string } | null;
  } | null;
};

export function AdminUpgrades() {
  const [items, setItems] = useState<Upgrade[] | null>(null);
  const [activating, setActivating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/admin/upgrades', { credentials: 'same-origin' });
    const json = res.ok ? await res.json() : null;
    setItems(json?.items ?? []);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function activate(u: Upgrade) {
    if (!u.user?.business) return;
    setActivating(u.id);
    setError(null);
    try {
      const res = await fetch('/api/admin/subscription/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          businessId: u.user.business.id,
          monthsPaid: 1,
          paymentRef: u.detail?.referenceId ?? null,
          paymentMethod: 'MOMO',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? `HTTP ${res.status}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed');
    } finally {
      setActivating(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <header className="mb-4">
        <h1 className="font-display text-3xl">Pending upgrades</h1>
        <p className="text-sm text-muted-foreground">
          Users who tapped &ldquo;Upgrade&rdquo; in the Kozi app and are still on the Free tier.
        </p>
      </header>

      {error && (
        <p className="mb-3 rounded-2xl border border-destructive/30 bg-destructive/15 px-3 py-2 text-xs text-destructive-foreground">
          {error}
        </p>
      )}

      {!items ? (
        <Skeleton className="h-40 rounded-2xl bg-foreground/5" />
      ) : items.length === 0 ? (
        <Card className="border-border/40 bg-surface-soft/40">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No pending upgrade requests in the last 60 days.
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-2">
          {items.map((u) => (
            <li key={u.id}>
              <Card className="border-border/40 bg-surface-soft/50">
                <CardContent className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {u.user?.business?.name ?? '(business deleted)'}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {u.user?.phone}
                      {u.user?.business?.sector ? ` · ${u.user.business.sector}` : ''}
                      {u.detail?.referenceId ? ` · ref ${u.detail.referenceId}` : ''}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Requested {fmtDate(u.requestedAt)}
                    </p>
                  </div>
                  <Badge variant="muted">FREE</Badge>
                  <Button
                    size="sm"
                    onClick={() => void activate(u)}
                    disabled={activating !== null || !u.user?.business}
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                    {activating === u.id ? 'Activating…' : 'Activate Premium'}
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
