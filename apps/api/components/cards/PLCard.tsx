'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, TrendingDown, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtPct, fmtRwf, humanCategory } from '@/lib/format';

type PLData = {
  period: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number;
  revenueByCategory: Array<{ category: string; amount: number; pct: number }>;
  expensesByCategory: Array<{ category: string; amount: number; pct: number }>;
  transactionCount: number;
  dataCompleteness: number;
  comparison?: { prevPeriod: string; revenueChange: number; expenseChange: number; profitChange: number };
  year: number;
  month: number;
};

export function PLCard({ pl }: { pl: PLData }) {
  const chartData = [
    { name: 'Revenue', value: pl.totalRevenue, fill: '#10b981' },
    { name: 'Expenses', value: pl.totalExpenses, fill: '#ef4444' },
    { name: 'Profit', value: Math.max(0, pl.netProfit), fill: '#3b82f6' },
  ];

  const profitTrend = pl.comparison?.profitChange ?? 0;

  return (
    <Card className="w-full">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>P&L — {pl.period}</CardTitle>
          <CardDescription>
            {pl.transactionCount} transactions · {pl.dataCompleteness}/100 completeness
          </CardDescription>
        </div>
        {pl.comparison && (
          <Badge variant={profitTrend >= 0 ? 'success' : 'destructive'} className="gap-1">
            {profitTrend >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {fmtPct(profitTrend, true)} vs {pl.comparison.prevPeriod}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Stat label="Revenue" value={fmtRwf(pl.totalRevenue)} tone="positive" />
          <Stat label="Expenses" value={fmtRwf(pl.totalExpenses)} tone="negative" />
          <Stat
            label="Net profit"
            value={fmtRwf(pl.netProfit)}
            tone={pl.netProfit >= 0 ? 'positive' : 'negative'}
            footer={`Margin ${fmtPct(pl.profitMargin)}`}
          />
        </dl>

        <div className="h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" fontSize={12} stroke="#6b7280" />
              <YAxis fontSize={11} stroke="#6b7280" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} width={48} />
              <Tooltip
                formatter={(value: number) => fmtRwf(value)}
                contentStyle={{ fontSize: 12, borderRadius: 8 }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {(pl.revenueByCategory.length > 0 || pl.expensesByCategory.length > 0) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Breakdown title="Revenue" rows={pl.revenueByCategory.slice(0, 4)} />
            <Breakdown title="Expenses" rows={pl.expensesByCategory.slice(0, 4)} />
          </div>
        )}

        {pl.dataCompleteness < 70 && (
          <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Data completeness is only {pl.dataCompleteness}/100 — record any missing transactions
            for a fuller picture.
          </div>
        )}
      </CardContent>

      <CardFooter className="flex-wrap justify-end gap-2">
        <a
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          href={`/api/sme/report/pl?year=${pl.year}&month=${pl.month}`}
          target="_blank"
          rel="noreferrer"
        >
          <Download className="mr-2 h-4 w-4" /> Download PDF
        </a>
      </CardFooter>
    </Card>
  );
}

function Stat({
  label,
  value,
  tone,
  footer,
}: {
  label: string;
  value: string;
  tone: 'positive' | 'negative' | 'neutral';
  footer?: string;
}) {
  const tint =
    tone === 'positive'
      ? 'text-emerald-600'
      : tone === 'negative'
        ? 'text-red-600'
        : 'text-foreground';
  return (
    <div className="rounded-md border bg-background/40 px-3 py-2">
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`text-base font-semibold ${tint}`}>{value}</dd>
      {footer && <dd className="text-[10px] text-muted-foreground">{footer}</dd>}
    </div>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ category: string; amount: number; pct: number }>;
}) {
  return (
    <div className="rounded-md border bg-background/40 p-3">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No data.</p>
      ) : (
        <ul className="space-y-1 text-xs">
          {rows.map((r) => (
            <li key={r.category} className="flex items-baseline justify-between gap-2">
              <span>{humanCategory(r.category)}</span>
              <span className="font-medium tabular-nums">{fmtRwf(r.amount)}</span>
              <span className="w-10 text-right text-muted-foreground tabular-nums">{fmtPct(r.pct)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
