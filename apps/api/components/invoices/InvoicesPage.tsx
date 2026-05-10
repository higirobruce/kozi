'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  Download,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { fmtDate, fmtRwf } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type InvoiceStatus = 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE' | 'CANCELLED';

type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string | null;
  subtotal: string;
  vatAmount: string;
  total: string;
  status: InvoiceStatus;
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
  items?: unknown;
};

type InvoiceDetail = InvoiceRow & {
  items: Array<{ description: string; qty: number; unitPrice: number; total: number }>;
};

const FILTERS: Array<{ label: string; value: 'ALL' | InvoiceStatus }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Sent', value: 'SENT' },
  { label: 'Paid', value: 'PAID' },
  { label: 'Overdue', value: 'OVERDUE' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

const STATUS_TONE: Record<InvoiceStatus, 'muted' | 'success' | 'warning' | 'destructive'> = {
  DRAFT: 'muted',
  SENT: 'muted',
  PAID: 'success',
  OVERDUE: 'destructive',
  CANCELLED: 'muted',
};

export function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [filter, setFilter] = useState<'ALL' | InvoiceStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch('/api/sme/invoice/list?limit=100', { credentials: 'same-origin' });
      const json = (await res.json()) as { items?: InvoiceRow[] };
      setInvoices(json.items ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(
    () => (filter === 'ALL' ? invoices : invoices.filter((i) => i.status === filter)),
    [invoices, filter],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: invoices.length };
    for (const i of invoices) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [invoices]);

  return (
    <main className="mx-auto flex h-screen w-full max-w-5xl flex-col px-4 py-6 md:px-8">
      <header className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => router.push('/sme')}
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-surface-soft/50 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to chat
        </button>
        <h1 className="font-display text-2xl">Invoices</h1>
      </header>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map(({ label, value }) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition',
              filter === value
                ? 'border-foreground/30 bg-bubble-user text-bubble-user-foreground'
                : 'border-border/40 bg-surface-soft/40 text-foreground/70 hover:bg-surface-soft hover:text-foreground',
            )}
          >
            {label}
            <span className="text-[10px] tabular-nums opacity-70">{counts[value] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto pr-1">
        {loading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
        ) : filtered.length === 0 ? (
          <Card className="border-border/40 bg-surface-soft/40">
            <CardContent className="py-10 text-center">
              <p className="text-sm font-medium">No invoices in this view yet.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create one from the chat:{' '}
                <em>“Create an invoice for Acme — 2 services @ 50,000”</em>.
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="space-y-2">
            {filtered.map((inv) => (
              <InvoiceListItem
                key={inv.id}
                invoice={inv}
                open={openId === inv.id}
                onToggle={() => setOpenId(openId === inv.id ? null : inv.id)}
                onChanged={refresh}
              />
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

function InvoiceListItem({
  invoice,
  open,
  onToggle,
  onChanged,
}: {
  invoice: InvoiceRow;
  open: boolean;
  onToggle: () => void;
  onChanged: () => Promise<void> | void;
}) {
  return (
    <li>
      <Card className="border-border/40 bg-surface-soft/50">
        <CardContent className="space-y-2 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggle}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{invoice.customerName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {invoice.invoiceNumber} · issued {fmtDate(invoice.issuedAt)}
                  {invoice.dueAt ? ` · due ${fmtDate(invoice.dueAt)}` : ''}
                </p>
              </div>
              <p className="shrink-0 font-medium tabular-nums">{fmtRwf(invoice.total)}</p>
            </button>
            <Badge variant={STATUS_TONE[invoice.status]} className="shrink-0">
              {invoice.status}
            </Badge>
          </div>

          {open && <ExpandedActions invoice={invoice} onChanged={onChanged} />}
        </CardContent>
      </Card>
    </li>
  );
}

function ExpandedActions({
  invoice,
  onChanged,
}: {
  invoice: InvoiceRow;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState<null | string>(null);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<InvoiceDetail['items'] | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmingPay, setConfirmingPay] = useState(false);

  // Lazy-load full invoice (for items) on first expand.
  useEffect(() => {
    if (items != null) return;
    fetch(`/api/sme/invoice/${invoice.id}`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { invoice?: InvoiceDetail } | null) => {
        if (json?.invoice?.items) setItems(json.invoice.items);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function patch(body: Record<string, unknown>, action: string) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/sme/invoice/${invoice.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? `HTTP ${res.status}`);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  }

  async function deleteInvoice() {
    if (!confirm(`Delete invoice ${invoice.invoiceNumber}? This cannot be undone.`)) return;
    setBusy('delete');
    setError(null);
    try {
      const res = await fetch(`/api/sme/invoice/${invoice.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? `HTTP ${res.status}`);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(null);
    }
  }

  const isDraft = invoice.status === 'DRAFT';
  const canMarkSent = invoice.status === 'DRAFT';
  const canMarkPaid = invoice.status === 'SENT' || invoice.status === 'OVERDUE';
  const canCancel = !['PAID', 'CANCELLED'].includes(invoice.status);

  return (
    <div className="mt-2 space-y-3 border-t border-border/30 pt-3">
      {items && items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border/30 bg-surface-deep/40">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Unit price</th>
                <th className="px-3 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i} className="border-t border-border/30">
                  <td className="px-3 py-2">{it.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{it.qty}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtRwf(it.unitPrice)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtRwf(it.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <a
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          href={`/api/sme/invoice/${invoice.id}/pdf`}
          target="_blank"
          rel="noreferrer"
        >
          <Download className="mr-2 h-3.5 w-3.5" /> PDF
        </a>
        {canMarkSent && (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy !== null}
            onClick={() => patch({ status: 'SENT' }, 'mark-sent')}
          >
            <Send className="mr-2 h-3.5 w-3.5" />
            {busy === 'mark-sent' ? 'Marking…' : 'Mark sent'}
          </Button>
        )}
        {canMarkPaid && !confirmingPay && (
          <Button size="sm" disabled={busy !== null} onClick={() => setConfirmingPay(true)}>
            <Check className="mr-2 h-3.5 w-3.5" />
            Mark paid
          </Button>
        )}
        {isDraft && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => setEditing((v) => !v)}
          >
            <Pencil className="mr-2 h-3.5 w-3.5" />
            {editing ? 'Close edit' : 'Edit'}
          </Button>
        )}
        {canCancel && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => {
              if (confirm(`Cancel invoice ${invoice.invoiceNumber}?`)) {
                void patch({ status: 'CANCELLED' }, 'cancel');
              }
            }}
          >
            <X className="mr-2 h-3.5 w-3.5" />
            Cancel
          </Button>
        )}
        {isDraft && (
          <Button
            size="sm"
            variant="destructive"
            disabled={busy !== null}
            onClick={deleteInvoice}
          >
            <Trash2 className="mr-2 h-3.5 w-3.5" />
            {busy === 'delete' ? 'Deleting…' : 'Delete'}
          </Button>
        )}
      </div>

      {confirmingPay && canMarkPaid && (
        <MarkPaidForm
          onCancel={() => setConfirmingPay(false)}
          onConfirm={async (paymentMethod) => {
            await patch({ status: 'PAID', paymentMethod }, 'mark-paid');
            setConfirmingPay(false);
          }}
          busy={busy === 'mark-paid'}
        />
      )}

      {editing && isDraft && (
        <EditDraftForm
          invoice={invoice}
          busy={busy === 'edit'}
          onSubmit={async (changes) => {
            await patch(changes, 'edit');
            setEditing(false);
          }}
        />
      )}

      {error && (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/15 px-3 py-2 text-xs text-destructive-foreground">
          {error}
        </p>
      )}
    </div>
  );
}

function MarkPaidForm({
  onConfirm,
  onCancel,
  busy,
}: {
  onConfirm: (paymentMethod: 'MOMO' | 'CASH' | 'BANK' | 'CHEQUE') => Promise<void>;
  onCancel: () => void;
  busy: boolean;
}) {
  const [method, setMethod] = useState<'MOMO' | 'CASH' | 'BANK' | 'CHEQUE'>('CASH');
  return (
    <div className="rounded-2xl border border-border/40 bg-surface-soft/60 p-3 text-sm">
      <p className="text-xs text-muted-foreground">
        How was this invoice paid? An income transaction will be recorded so your P&amp;L picks it up.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(['MOMO', 'CASH', 'BANK', 'CHEQUE'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMethod(m)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs transition',
              method === m
                ? 'border-foreground/30 bg-bubble-user text-bubble-user-foreground'
                : 'border-border/40 bg-surface-base/40 text-foreground/70 hover:bg-surface-base/60',
            )}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void onConfirm(method)}>
          {busy ? 'Saving…' : 'Confirm payment'}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function EditDraftForm({
  invoice,
  onSubmit,
  busy,
}: {
  invoice: InvoiceRow;
  onSubmit: (changes: Record<string, unknown>) => Promise<void>;
  busy: boolean;
}) {
  const [name, setName] = useState(invoice.customerName);
  const [phone, setPhone] = useState(invoice.customerPhone ?? '');
  const [dueAt, setDueAt] = useState(invoice.dueAt ? invoice.dueAt.slice(0, 10) : '');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const changes: Record<string, unknown> = {};
        if (name !== invoice.customerName) changes.customerName = name;
        if ((invoice.customerPhone ?? '') !== phone) changes.customerPhone = phone || null;
        const newDueAt = dueAt ? new Date(`${dueAt}T00:00:00`).toISOString() : null;
        const oldDueAt = invoice.dueAt ?? null;
        if (newDueAt !== oldDueAt) changes.dueAt = newDueAt;
        if (Object.keys(changes).length === 0) return;
        void onSubmit(changes);
      }}
      className="rounded-2xl border border-border/40 bg-surface-soft/60 p-3 text-sm space-y-2"
    >
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Customer
          </span>
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Phone
          </span>
          <Input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="optional"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Due date
          </span>
          <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </label>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Line items can&apos;t be edited yet — delete this draft and recreate via chat to change them.
      </p>
      <div>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
