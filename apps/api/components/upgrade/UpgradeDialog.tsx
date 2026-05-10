'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { fmtRwf } from '@/lib/format';

type UpgradeContext = {
  /** Short title shown at the top of the dialog (e.g. 'Premium feature'). */
  title?: string;
  /** Plain-language explanation from the gate response. */
  reason: string;
  /** Display price — defaults to 5,000 RWF/month. */
  monthlyPriceRwf?: number;
};

export function UpgradeDialog({
  open,
  onClose,
  context,
}: {
  open: boolean;
  onClose: () => void;
  context: UpgradeContext | null;
}) {
  const [requesting, setRequesting] = useState(false);
  const [response, setResponse] = useState<{ ok: boolean; message: string } | null>(null);

  const price = context?.monthlyPriceRwf ?? 5_000;

  async function requestUpgrade() {
    setRequesting(true);
    setResponse(null);
    try {
      const res = await fetch('/api/sme/subscription/upgrade', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      const msg = json?.payment?.message ?? json?.error ?? 'Request submitted.';
      setResponse({ ok: res.ok, message: msg });
    } catch {
      setResponse({ ok: false, message: 'Network error — please try again.' });
    } finally {
      setRequesting(false);
    }
  }

  function close() {
    onClose();
    // Reset request feedback so a future open starts clean.
    setTimeout(() => setResponse(null), 200);
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          {context?.title ?? 'Premium feature'}
        </span>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-foreground/80">
          {context?.reason ??
            'This feature is available on the Premium plan. Upgrade to keep using it.'}
        </p>

        <div className="rounded-2xl border border-border/40 bg-surface-deep/40 p-3">
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Premium · monthly
          </p>
          <p className="mt-1 font-display text-2xl">{fmtRwf(price)}</p>
          <ul className="mt-2 space-y-1 text-xs text-foreground/70">
            <li>· Unlimited transactions and invoices</li>
            <li>· PDF P&amp;L reports + invoice + loan packages</li>
            <li>· Priority responses</li>
          </ul>
        </div>

        {response ? (
          <div
            className={`rounded-2xl border px-3 py-2 text-xs ${
              response.ok
                ? 'border-accent/30 bg-accent/10 text-accent-foreground'
                : 'border-destructive/30 bg-destructive/15 text-destructive-foreground'
            }`}
          >
            {response.message}
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            Mobile-money payment is being wired up. In beta, we activate Premium manually after
            you request an upgrade — usually within a day. Need it sooner? Reach out directly.
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={close}>
            Maybe later
          </Button>
          <Button onClick={requestUpgrade} disabled={requesting || response?.ok === true}>
            {response?.ok ? 'Request sent' : requesting ? 'Requesting…' : 'Upgrade now'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
