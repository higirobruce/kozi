'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { fmtRwf } from '@/lib/format';

type Metrics = {
  totalBusinesses: number;
  totalUsers: number;
  bySubscription: { FREE: number; PREMIUM: number; GRACE: number; EXPIRED: number; CANCELLED: number };
  transactionsThisMonth: number;
  revenueThisMonth: number;
  invoicesThisMonth: number;
  upgradesPendingLast7d: number;
  recentSignups7d: number;
};

export function AdminDashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/metrics', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setMetrics(j?.metrics ?? null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <header className="mb-6">
        <h1 className="font-display text-3xl">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Snapshot of all SME businesses on the platform.
        </p>
      </header>

      {loading || !metrics ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl bg-foreground/5" />
          ))}
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Businesses" value={metrics.totalBusinesses.toLocaleString('en-US')} />
            <Stat label="Users" value={metrics.totalUsers.toLocaleString('en-US')} />
            <Stat
              label="New (7d)"
              value={metrics.recentSignups7d.toLocaleString('en-US')}
            />
            <Stat
              label="Pending upgrades"
              value={metrics.upgradesPendingLast7d.toLocaleString('en-US')}
              hint="Last 7 days"
              cta={metrics.upgradesPendingLast7d > 0 ? '/admin/upgrades' : undefined}
            />
          </section>

          <section className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <Card className="border-border/40 bg-surface-soft/50">
              <CardHeader>
                <CardTitle className="font-display text-base">Subscription mix</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <Row label="Premium" value={metrics.bySubscription.PREMIUM} tone="success" />
                <Row label="Grace" value={metrics.bySubscription.GRACE} tone="warning" />
                <Row label="Free" value={metrics.bySubscription.FREE} tone="muted" />
                <Row label="Expired" value={metrics.bySubscription.EXPIRED} tone="muted" />
                {metrics.bySubscription.CANCELLED > 0 && (
                  <Row label="Cancelled" value={metrics.bySubscription.CANCELLED} tone="muted" />
                )}
              </CardContent>
            </Card>

            <Card className="border-border/40 bg-surface-soft/50">
              <CardHeader>
                <CardTitle className="font-display text-base">This month</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Row
                  label="Transactions"
                  value={metrics.transactionsThisMonth.toLocaleString('en-US')}
                />
                <Row
                  label="Revenue logged"
                  value={fmtRwf(metrics.revenueThisMonth)}
                />
                <Row
                  label="Invoices issued"
                  value={metrics.invoicesThisMonth.toLocaleString('en-US')}
                />
              </CardContent>
            </Card>

            <Card className="border-border/40 bg-surface-soft/50">
              <CardHeader>
                <CardTitle className="font-display text-base">Quick links</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <LinkRow href="/admin/businesses" label="All businesses" />
                <LinkRow href="/admin/upgrades" label="Pending upgrades" />
                <LinkRow href="/admin/audit" label="Recent audit log" />
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  cta,
}: {
  label: string;
  value: string;
  hint?: string;
  cta?: string;
}) {
  const inner = (
    <div className="rounded-2xl border border-border/40 bg-surface-soft/50 px-4 py-3 ring-soft transition hover:bg-surface-soft/70">
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
      {hint && <p className="text-[10px] text-foreground/55">{hint}</p>}
    </div>
  );
  return cta ? <Link href={cta}>{inner}</Link> : inner;
}

function Row({
  label,
  value,
  tone = 'muted',
}: {
  label: string;
  value: string | number;
  tone?: 'success' | 'warning' | 'muted';
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-foreground/70">{label}</span>
      <Badge variant={tone}>{value}</Badge>
    </div>
  );
}

function LinkRow({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-xl px-2 py-1.5 text-foreground/80 transition hover:bg-surface-base/50 hover:text-foreground"
    >
      <span>{label}</span>
      <span className="text-foreground/55">→</span>
    </Link>
  );
}
