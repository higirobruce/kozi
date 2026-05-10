'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtRwf } from '@/lib/format';

type InvoicePreview = {
  customerName: string;
  items: Array<{ description: string; qty: number; unitPrice: number; total: number }>;
  subtotal: number;
  vatAmount: number;
  total: number;
  vatApplied: boolean;
};

export function InvoicePreviewCard({ data }: { data: InvoicePreview }) {
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Invoice preview · {data.customerName}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Unit price</th>
                <th className="px-3 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((it, i) => (
                <tr key={i} className="border-t">
                  <td className="px-3 py-2">{it.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{it.qty}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtRwf(it.unitPrice)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtRwf(it.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="space-y-1 text-sm">
          <Row label="Subtotal" value={fmtRwf(data.subtotal)} />
          {data.vatApplied && <Row label="VAT (18%)" value={fmtRwf(data.vatAmount)} />}
          <Row label="Total" value={fmtRwf(data.total)} bold />
        </dl>

        <p className="text-[11px] text-muted-foreground">
          {data.vatApplied
            ? 'VAT applied — 18% added to subtotal.'
            : 'VAT not applied — business is not VAT-registered.'}{' '}
          Reply <strong>yes</strong> in the chat to save this invoice, or <strong>no</strong> to
          cancel.
        </p>
      </CardContent>
    </Card>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-baseline justify-between border-b pb-1 last:border-0 last:pb-0">
      <dt className={bold ? 'font-semibold' : 'text-muted-foreground'}>{label}</dt>
      <dd className={`tabular-nums ${bold ? 'text-base font-semibold' : ''}`}>{value}</dd>
    </div>
  );
}
