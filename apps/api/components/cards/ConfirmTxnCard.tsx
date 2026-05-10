'use client';

import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtRwf, humanCategory } from '@/lib/format';

type Confirm = {
  direction: 'INBOUND' | 'OUTBOUND';
  amount: number;
  paymentMethod: 'MOMO' | 'CASH' | 'BANK' | 'CHEQUE';
  description: string | null;
  counterparty: string | null;
  autoCategoryHint: string;
};

export function ConfirmTxnCard({ data }: { data: Confirm }) {
  const isIncome = data.direction === 'INBOUND';
  const Icon = isIncome ? ArrowDownLeft : ArrowUpRight;
  return (
    <Card className="w-full border-border/40 bg-bubble-agent text-bubble-agent-foreground ring-soft">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display text-lg">
          <Icon className="h-4 w-4 opacity-80" />
          <span>{isIncome ? 'Confirm income' : 'Confirm expense'}</span>
          <Badge variant={isIncome ? 'success' : 'warning'}>
            {humanCategory(data.autoCategoryHint)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <Row label="Amount" value={<span className="font-medium">{fmtRwf(data.amount)}</span>} />
        <Row label="Payment" value={data.paymentMethod} />
        {data.description && <Row label="Description" value={data.description} />}
        {data.counterparty && <Row label="Counterparty" value={data.counterparty} />}
        <p className="pt-2 text-xs text-foreground/60">
          Reply <strong>yes</strong> to save, or <strong>no</strong> to cancel.
        </p>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-border/20 py-1 last:border-0">
      <span className="text-xs text-foreground/55">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
