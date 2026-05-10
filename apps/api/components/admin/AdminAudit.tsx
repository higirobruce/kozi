'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Entry = {
  id: string;
  action: string;
  detail: unknown;
  createdAt: string;
  user: { id: string; phone: string } | null;
};

export function AdminAudit() {
  const [items, setItems] = useState<Entry[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  async function load(opts: { reset?: boolean; cursor?: string | null; action?: string | null } = {}) {
    setLoading(true);
    const params = new URLSearchParams();
    if (opts.cursor) params.set('cursor', opts.cursor);
    if (opts.action) params.set('action', opts.action);
    params.set('limit', '50');
    const res = await fetch(`/api/admin/audit?${params}`, { credentials: 'same-origin' });
    const json = res.ok ? await res.json() : { items: [], actions: [], nextCursor: null };
    setItems((prev) => (opts.reset ? json.items : [...prev, ...json.items]));
    if (json.actions?.length) setActions(json.actions);
    setCursor(json.nextCursor ?? null);
    setHasMore(Boolean(json.nextCursor));
    setLoading(false);
  }

  useEffect(() => {
    void load({ reset: true, action: filter });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <header className="mb-4">
        <h1 className="font-display text-3xl">Audit log</h1>
        <p className="text-sm text-muted-foreground">
          Every sensitive action — sign-ins, business edits, PDF downloads, subscription
          activations.
        </p>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <FilterPill label="All" active={filter === null} onClick={() => setFilter(null)} />
        {actions.map((a) => (
          <FilterPill
            key={a}
            label={a}
            active={filter === a}
            onClick={() => setFilter(filter === a ? null : a)}
          />
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border/40 bg-surface-soft/50">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-deep/40 text-[10px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2">Detail</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && !loading ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                  No audit entries match this filter.
                </td>
              </tr>
            ) : (
              items.map((e) => (
                <tr key={e.id} className="border-t border-border/30 align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {new Date(e.createdAt).toLocaleString('en-GB')}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={toneFor(e.action)}>{e.action}</Badge>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {e.user ? (
                      <>
                        <span className="font-mono">{e.user.phone}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-foreground/70">
                    {detailString(e.detail)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {loading && items.length === 0 && (
        <Skeleton className="mt-3 h-32 rounded-2xl bg-foreground/5" />
      )}

      {hasMore && (
        <div className="mt-3 flex justify-center">
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void load({ cursor, action: filter })}
          >
            {loading ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}
    </div>
  );
}

function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-[11px] transition',
        active
          ? 'border-foreground/30 bg-bubble-user text-bubble-user-foreground'
          : 'border-border/40 bg-surface-base/40 text-foreground/70 hover:bg-surface-base/60',
      )}
    >
      {label}
    </button>
  );
}

function toneFor(action: string): 'success' | 'warning' | 'destructive' | 'muted' {
  if (action.includes('DELETED') || action.includes('CANCEL')) return 'destructive';
  if (action.includes('SUBSCRIPTION_ACTIVATED') || action.includes('PAID')) return 'success';
  if (action.includes('UPGRADE') || action.includes('OVERDUE')) return 'warning';
  return 'muted';
}

function detailString(detail: unknown): string {
  if (detail == null || (typeof detail === 'object' && Object.keys(detail as object).length === 0)) {
    return '—';
  }
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}
