'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtRwf } from '@/lib/format';

type TaxItem = {
  type: 'VAT' | 'INCOME_TAX';
  period: string;
  dueDate: string;
  daysUntilDue: number;
  status: 'PENDING' | 'OVERDUE';
  estimatedAmount: number;
  estimateLabel: string;
};

function statusBadge(item: TaxItem) {
  if (item.status === 'OVERDUE') {
    return (
      <Badge variant="destructive">
        Overdue · {Math.abs(item.daysUntilDue)} days
      </Badge>
    );
  }
  if (item.daysUntilDue <= 14) return <Badge variant="warning">Due in {item.daysUntilDue} days</Badge>;
  return <Badge variant="muted">Due in {item.daysUntilDue} days</Badge>;
}

export function TaxCard({ data }: { data: { items: TaxItem[] } }) {
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Tax position</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming tax obligations on file.</p>
        ) : (
          data.items.map((item, i) => (
            <div key={i} className="rounded-md border bg-background/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">
                    {item.type === 'VAT' ? 'VAT' : 'Income tax'} · {item.period}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Due {new Date(item.dueDate).toLocaleDateString('en-GB')}
                  </p>
                </div>
                {statusBadge(item)}
              </div>
              <p className="mt-2 text-sm">
                Estimated amount:{' '}
                <span className="font-semibold">{fmtRwf(item.estimatedAmount)}</span>
              </p>
              <p className="mt-1 text-[11px] italic text-muted-foreground">{item.estimateLabel}</p>
            </div>
          ))
        )}
        <p className="text-[11px] text-muted-foreground">
          File on the RRA portal:{' '}
          <a href="https://rra.gov.rw" target="_blank" rel="noreferrer" className="underline">
            rra.gov.rw
          </a>
        </p>
      </CardContent>
    </Card>
  );
}
