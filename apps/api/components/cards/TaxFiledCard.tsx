'use client';

import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtRwf } from '@/lib/format';

type Filed = {
  id: string;
  taxType: 'VAT' | 'INCOME_TAX';
  period: string;
  amount: number;
  acknowledgementNo: string;
  paymentReference: string;
  filedAt: string;
  stubbed?: boolean;
};

const TAX_LABEL: Record<Filed['taxType'], string> = {
  VAT: 'VAT',
  INCOME_TAX: 'Income tax',
};

export function TaxFiledCard({ data }: { data: Filed }) {
  return (
    <Card className="w-full border-emerald-200 bg-emerald-50/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 font-display text-base">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Check className="h-4 w-4" />
          </span>
          <span>
            {TAX_LABEL[data.taxType]} return filed · {data.period}
          </span>
          {data.stubbed && <Badge variant="muted">test</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <Row label="Declared" value={<span className="font-medium">{fmtRwf(data.amount)}</span>} />
        <Row label="RRA acknowledgement" value={<span className="font-mono text-xs">{data.acknowledgementNo}</span>} />
        <Row label="Payment reference" value={<span className="font-mono text-xs">{data.paymentReference}</span>} />
        {data.stubbed && (
          <p className="pt-2 text-xs text-muted-foreground">
            Test environment — no real declaration was filed with RRA.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-emerald-900/10 py-1 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
