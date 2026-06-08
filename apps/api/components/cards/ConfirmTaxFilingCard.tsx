'use client';

import { Check, FileText, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtRwf } from '@/lib/format';

type Confirm = {
  taxType: 'VAT' | 'INCOME_TAX';
  period: string;
  amount: number;
  dueDate: string;
  estimateLabel: string;
};

const TAX_LABEL: Record<Confirm['taxType'], string> = {
  VAT: 'VAT',
  INCOME_TAX: 'Income tax',
};

// `onAction` is supplied only to the confirm card that owns the live pending
// action; once answered, a new message appends and the buttons drop away.
export function ConfirmTaxFilingCard({
  data,
  onAction,
  actionsDisabled,
}: {
  data: Confirm;
  onAction?: (text: string) => void;
  actionsDisabled?: boolean;
}) {
  const due = new Date(data.dueDate);
  const dueLabel = Number.isNaN(due.getTime())
    ? data.dueDate
    : due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Card className="w-full border-border/40 bg-bubble-agent text-bubble-agent-foreground ring-soft">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display text-lg">
          <FileText className="h-4 w-4 opacity-80" />
          <span>File {TAX_LABEL[data.taxType]} return</span>
          <Badge variant="muted">{data.period}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <Row label="Declared amount" value={<span className="font-medium">{fmtRwf(data.amount)}</span>} />
        <Row label="Due date" value={dueLabel} />
        <Row label="Files to" value="RRA e-Tax" />
        <p className="pt-2 text-xs text-foreground/55">{data.estimateLabel}</p>

        {onAction && (
          <div className="flex gap-2 pt-3">
            <Button
              size="sm"
              variant="default"
              className="flex-1"
              disabled={actionsDisabled}
              onClick={() => onAction('yes')}
            >
              <Check className="h-4 w-4" />
              Submit to RRA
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
