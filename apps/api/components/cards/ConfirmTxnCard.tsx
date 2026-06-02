'use client';

import { ArrowDownLeft, ArrowUpRight, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

// `onAction` is supplied only to the confirm card that owns the live pending
// action (the last one in the latest message). Once the user answers, a new
// message is appended and this card is no longer "live", so the buttons drop
// away on their own — no per-card locking needed here.
export function ConfirmTxnCard({
  data,
  onAction,
  actionsDisabled,
}: {
  data: Confirm;
  onAction?: (text: string) => void;
  actionsDisabled?: boolean;
}) {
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

        {onAction && (
          <div className="flex gap-2 pt-3">
            <Button
              size="sm"
              variant={isIncome ? 'default' : 'secondary'}
              className="flex-1"
              disabled={actionsDisabled}
              onClick={() => onAction('yes')}
            >
              <Check className="h-4 w-4" />
              Save
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              disabled={actionsDisabled}
              onClick={() => onAction('no')}
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
        )}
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
