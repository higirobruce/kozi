'use client';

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
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span>{isIncome ? '➕ Confirm income' : '➖ Confirm expense'}</span>
          <Badge variant={isIncome ? 'success' : 'warning'}>
            {humanCategory(data.autoCategoryHint)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <Row label="Amount" value={<span className="font-semibold">{fmtRwf(data.amount)}</span>} />
        <Row label="Payment" value={data.paymentMethod} />
        {data.description && <Row label="Description" value={data.description} />}
        {data.counterparty && <Row label="Counterparty" value={data.counterparty} />}
        <p className="pt-2 text-xs text-muted-foreground">
          Reply <strong>yes</strong> to save, or <strong>no</strong> to cancel.
        </p>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b py-1 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
