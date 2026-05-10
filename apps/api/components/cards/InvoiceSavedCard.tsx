'use client';

import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { fmtRwf } from '@/lib/format';

type Saved = {
  id: string;
  invoiceNumber: string;
  total: string;
  vatAmount: string;
};

export function InvoiceSavedCard({ data }: { data: Saved }) {
  const vat = Number(data.vatAmount);
  return (
    <Card className="w-full border-emerald-200 bg-emerald-50/40">
      <CardContent className="flex items-center gap-3 py-3 text-sm">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <Check className="h-4 w-4" />
        </span>
        <div className="flex-1">
          <p className="font-medium">Invoice {data.invoiceNumber} saved</p>
          <p className="text-xs text-muted-foreground">
            Total {fmtRwf(Number(data.total))}
            {vat > 0 ? ` · incl. ${fmtRwf(vat)} VAT` : ''}
          </p>
        </div>
        <Badge variant="muted">DRAFT</Badge>
      </CardContent>
    </Card>
  );
}
