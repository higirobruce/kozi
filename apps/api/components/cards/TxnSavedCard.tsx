'use client';

import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { fmtRwf, humanCategory } from '@/lib/format';

type Saved = {
  id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  amount: string;
  category: string;
  paymentMethod: string;
};

export function TxnSavedCard({ data }: { data: Saved }) {
  const isIncome = data.direction === 'INBOUND';
  return (
    <Card className="w-full border-emerald-200 bg-emerald-50/40">
      <CardContent className="flex items-center gap-3 py-3 text-sm">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <Check className="h-4 w-4" />
        </span>
        <div className="flex-1">
          <p className="font-medium">
            {isIncome ? 'Income' : 'Expense'} saved · {fmtRwf(Number(data.amount))}
          </p>
          <p className="text-xs text-muted-foreground">
            {humanCategory(data.category)} · {data.paymentMethod}
          </p>
        </div>
        <Badge variant="muted">#{data.id.slice(-6)}</Badge>
      </CardContent>
    </Card>
  );
}
