'use client';

import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button-variants';
import { UpgradeDialog } from './UpgradeDialog';

type GatePayload = {
  error: 'PREMIUM_REQUIRED';
  gate?: string;
  reason?: string;
  monthlyPriceRwf?: number;
};

/**
 * Click-handler that downloads the PDF behind the link, but intercepts
 * the 402 PREMIUM_REQUIRED response and shows a friendly upgrade dialog
 * instead of opening the raw JSON in a new tab.
 *
 * Looks like the same outline-button as before; behaves a lot better.
 */
export function PdfDownloadButton({
  href,
  filename,
  children = 'Download PDF',
  size = 'sm',
  className,
  upgradeTitle = 'PDF reports are a Premium feature',
}: {
  href: string;
  filename?: string;
  children?: ReactNode;
  size?: 'sm' | 'default' | 'lg';
  className?: string;
  upgradeTitle?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [upgrade, setUpgrade] = useState<null | {
    reason: string;
    monthlyPriceRwf?: number;
  }>(null);
  const [error, setError] = useState<string | null>(null);

  async function onClick(e: React.MouseEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(href, { credentials: 'same-origin' });

      if (res.status === 402) {
        const json: GatePayload | null = await res.json().catch(() => null);
        setUpgrade({
          reason: json?.reason ?? 'This download is available on the Premium plan.',
          monthlyPriceRwf: json?.monthlyPriceRwf,
        });
        return;
      }

      if (!res.ok) {
        throw new Error(`Download failed (${res.status}).`);
      }

      // Success: stream into a blob, trigger a download via an Object URL.
      const blob = await res.blob();
      const dispositionName =
        filenameFromContentDisposition(res.headers.get('content-disposition')) ??
        filename ??
        'report.pdf';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dispositionName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Revoke after a short delay so the browser has time to start the download.
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className={cn(buttonVariants({ variant: 'outline', size }), className)}
        aria-busy={busy}
      >
        <Download className="mr-2 h-3.5 w-3.5" />
        {busy ? 'Preparing…' : children}
      </button>
      {error && (
        <p className="mt-1 text-[11px] text-destructive-foreground/80" role="alert">
          {error}
        </p>
      )}
      <UpgradeDialog
        open={upgrade !== null}
        onClose={() => setUpgrade(null)}
        context={
          upgrade
            ? {
                title: upgradeTitle,
                reason: upgrade.reason,
                monthlyPriceRwf: upgrade.monthlyPriceRwf,
              }
            : null
        }
      />
    </>
  );
}

function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename\*?=(?:UTF-8''|")?([^\";]+)/i.exec(header);
  return match ? decodeURIComponent(match[1]!.replace(/"$/, '')) : null;
}
