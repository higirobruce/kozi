'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type SubscriptionSummary = {
  tier: 'FREE' | 'PREMIUM';
  status: 'ACTIVE' | 'GRACE' | 'EXPIRED' | 'CANCELLED';
  isPremium: boolean;
  inGrace: boolean;
  expiresAt: string | null;
  freeLimitRemaining: number;
  transactionsThisMonth: number;
};

export function SubscriptionBadge({ subscription }: { subscription: SubscriptionSummary }) {
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (subscription.isPremium) {
    const tone = subscription.inGrace ? 'warning' : 'success';
    const expiry = subscription.expiresAt
      ? ` · until ${new Date(subscription.expiresAt).toLocaleDateString('en-GB')}`
      : '';
    return (
      <div className="flex items-center gap-2">
        <Badge variant={tone}>
          {subscription.inGrace ? 'GRACE' : 'PREMIUM'}
        </Badge>
        <span className="text-[11px] text-muted-foreground">{expiry}</span>
      </div>
    );
  }

  async function upgrade() {
    setRequesting(true);
    setMessage(null);
    try {
      const res = await fetch('/api/sme/subscription/upgrade', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      setMessage(json?.payment?.message ?? json?.error ?? 'Request submitted.');
    } catch {
      setMessage('Network error — please try again.');
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Badge variant="muted">FREE</Badge>
        <span className="text-[11px] text-muted-foreground">
          {subscription.freeLimitRemaining} of 50 left this month
        </span>
      </div>
      <Button onClick={upgrade} disabled={requesting} size="sm" variant="outline" className="w-full">
        <Sparkles className="mr-2 h-3 w-3" />
        {requesting ? 'Requesting…' : 'Upgrade · 5,000 RWF/month'}
      </Button>
      {message && <p className="text-[11px] text-muted-foreground">{message}</p>}
    </div>
  );
}
