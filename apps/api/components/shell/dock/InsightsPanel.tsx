'use client';

import { useEffect, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { fmtPct, fmtRwf } from '@/lib/format';

type Insights = {
  business: { name: string; sector: string };
  subscription: {
    tier: 'FREE' | 'PREMIUM';
    status: string;
    isPremium: boolean;
    transactionsThisMonth: number;
    freeLimitRemaining: number;
  };
  pl: {
    period: string;
    totalRevenue: number;
    totalExpenses: number;
    netProfit: number;
    profitMargin: number;
    transactionCount: number;
    dataCompleteness: number;
    profitChange: number | null;
  };
  tax:
    | {
        type: 'VAT' | 'INCOME_TAX';
        period: string;
        dueDate: string;
        daysUntilDue: number;
        status: 'PENDING' | 'OVERDUE';
        estimatedAmount: number;
      }
    | null;
  loan: { score: number; recommendedLenders: string[]; topGap: string | null };
};

export function InsightsPanel() {
  const [data, setData] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch('/api/sme/insights', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ok?: boolean } & Insights | null) => {
        if (cancelled) return;
        if (j?.ok) setData(j as Insights);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-4 w-24 bg-foreground/10" />
        <Skeleton className="h-16 w-full bg-foreground/10" />
        <Skeleton className="h-16 w-full bg-foreground/10" />
        <Skeleton className="h-12 w-full bg-foreground/10" />
      </div>
    );
  }

  if (!data) {
    return <p className="text-xs text-muted-foreground">Couldn’t load insights.</p>;
  }

  const trend = data.pl.profitChange ?? 0;
  const TrendIcon = trend >= 0 ? TrendingUp : TrendingDown;

  return (
    <div className="space-y-3">
      <h3 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        This month · {data.pl.period}
      </h3>

      <div className="rounded-2xl border border-border/30 bg-surface-deep/40 p-3">
        <div className="flex items-center justify-between text-[11px] text-foreground/55">
          <span>Net profit</span>
          {data.pl.profitChange != null && (
            <span className="inline-flex items-center gap-1">
              <TrendIcon className="h-3 w-3" />
              {fmtPct(trend, true)}
            </span>
          )}
        </div>
        <p
          className={`mt-1 font-display text-xl ${
            data.pl.netProfit >= 0 ? 'text-[#F2DEC4]' : 'text-[#F4B19D]'
          }`}
        >
          {fmtRwf(data.pl.netProfit)}
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
          <Mini label="Revenue" value={fmtRwf(data.pl.totalRevenue)} />
          <Mini label="Expenses" value={fmtRwf(data.pl.totalExpenses)} />
          <Mini label="Margin" value={fmtPct(data.pl.profitMargin)} />
          <Mini label="Txns" value={String(data.pl.transactionCount)} />
        </div>
      </div>

      <div className="rounded-2xl border border-border/30 bg-surface-deep/40 p-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-medium text-foreground/80">Next tax</h4>
          {data.tax ? (
            <Badge variant={data.tax.status === 'OVERDUE' ? 'destructive' : 'muted'}>
              {data.tax.status === 'OVERDUE'
                ? `${Math.abs(data.tax.daysUntilDue)}d overdue`
                : `${data.tax.daysUntilDue}d`}
            </Badge>
          ) : (
            <Badge variant="muted">none</Badge>
          )}
        </div>
        {data.tax && (
          <>
            <p className="mt-1 text-sm">
              {data.tax.type === 'VAT' ? 'VAT' : 'Income tax'} · {data.tax.period}
            </p>
            <p className="text-[11px] text-foreground/55">
              Estimate: {fmtRwf(data.tax.estimatedAmount)}
            </p>
          </>
        )}
      </div>

      <div className="rounded-2xl border border-border/30 bg-surface-deep/40 p-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-medium text-foreground/80">Loan readiness</h4>
          <Badge variant={data.loan.score >= 70 ? 'success' : data.loan.score >= 40 ? 'warning' : 'destructive'}>
            {data.loan.score}/100
          </Badge>
        </div>
        {data.loan.topGap && (
          <p className="mt-1 text-[11px] text-foreground/65">Top action: {data.loan.topGap}</p>
        )}
      </div>

      <div className="rounded-2xl border border-border/30 bg-surface-deep/40 p-3">
        <h4 className="text-[11px] font-medium text-foreground/80">Subscription</h4>
        <p className="mt-1 text-sm">
          {data.subscription.isPremium ? 'Premium' : 'Free'} ·{' '}
          {data.subscription.transactionsThisMonth}/50 txns
        </p>
      </div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-base/40 px-2 py-1">
      <p className="text-[10px] uppercase tracking-wide text-foreground/55">{label}</p>
      <p className="text-xs font-medium tabular-nums">{value}</p>
    </div>
  );
}
