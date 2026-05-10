'use client';

import { useEffect, useMemo, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { fmtDate, fmtRwf, humanCategory } from '@/lib/format';

type Row = {
  id: string;
  name: string;
  sector: string;
  vatRegistered: boolean;
  rdbRegistered: boolean;
  tinRegistered: boolean;
  createdAt: string;
  user: { id: string; phone: string; language: string; createdAt: string } | null;
  subscription: {
    tier: 'FREE' | 'PREMIUM';
    status: string;
    expiresAt: string | null;
    isPremium: boolean;
    inGrace: boolean;
  };
  transactionsThisMonth: number;
  revenueThisMonth: number;
  totalTransactions: number;
  totalRevenue: number;
  lastActivityAt: string | null;
};

export function AdminBusinesses() {
  const [items, setItems] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    fetch('/api/admin/businesses', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setItems(j?.items ?? []))
      .catch(() => setItems([]));
  }, []);

  const rows = useMemo(() => {
    if (!items) return null;
    if (!filter.trim()) return items;
    const q = filter.toLowerCase();
    return items.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.user?.phone ?? '').toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q),
    );
  }, [items, filter]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Businesses</h1>
          <p className="text-sm text-muted-foreground">
            All onboarded businesses, sorted by signup date.
          </p>
        </div>
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search by business / phone / sector"
          className="w-full max-w-xs"
        />
      </header>

      {!rows ? (
        <Skeleton className="h-72 rounded-2xl bg-foreground/5" />
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-border/40 bg-surface-soft/40 p-8 text-center text-sm text-muted-foreground">
          No businesses match this filter.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border/40 bg-surface-soft/50">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-deep/40 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <Th>Business</Th>
                <Th>Owner</Th>
                <Th>Tier</Th>
                <Th right>Txns / mo</Th>
                <Th right>Revenue / mo</Th>
                <Th right>Total revenue</Th>
                <Th>Last activity</Th>
                <Th>Joined</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border/30">
                  <Td>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {humanCategory(r.sector)}
                      {r.vatRegistered ? ' · VAT' : ''}
                      {r.rdbRegistered ? ' · RDB' : ''}
                      {r.tinRegistered ? ' · TIN' : ''}
                    </div>
                  </Td>
                  <Td>
                    <div className="font-mono text-xs">{r.user?.phone ?? '—'}</div>
                    <div className="text-[11px] text-muted-foreground">{r.user?.language ?? ''}</div>
                  </Td>
                  <Td>
                    <Badge variant={r.subscription.isPremium ? (r.subscription.inGrace ? 'warning' : 'success') : 'muted'}>
                      {r.subscription.inGrace ? 'GRACE' : r.subscription.tier}
                    </Badge>
                    {r.subscription.expiresAt && (
                      <div className="text-[10px] text-muted-foreground">
                        until {fmtDate(r.subscription.expiresAt)}
                      </div>
                    )}
                  </Td>
                  <Td right tabular>{r.transactionsThisMonth}</Td>
                  <Td right tabular>{fmtRwf(r.revenueThisMonth)}</Td>
                  <Td right tabular>{fmtRwf(r.totalRevenue)}</Td>
                  <Td>{fmtDate(r.lastActivityAt) || '—'}</Td>
                  <Td>{fmtDate(r.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return (
    <th className={`px-3 py-2 ${right ? 'text-right' : ''}`}>{children}</th>
  );
}

function Td({
  children,
  right,
  tabular,
}: {
  children: React.ReactNode;
  right?: boolean;
  tabular?: boolean;
}) {
  return (
    <td
      className={`px-3 py-3 align-top ${right ? 'text-right' : ''} ${tabular ? 'tabular-nums' : ''}`}
    >
      {children}
    </td>
  );
}
