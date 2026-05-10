'use client';

import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Notification = {
  id: string;
  kind: 'PL_DIGEST' | 'TAX_DEADLINE' | 'WEEKLY_REVENUE' | 'LOW_MARGIN';
  title: string;
  body: string;
  createdAt: string;
};

const KIND_LABEL: Record<Notification['kind'], string> = {
  PL_DIGEST: 'P&L digest',
  TAX_DEADLINE: 'Tax',
  WEEKLY_REVENUE: 'Weekly digest',
  LOW_MARGIN: 'Margin alert',
};

const KIND_TONE: Record<Notification['kind'], 'muted' | 'warning' | 'success' | 'destructive'> = {
  PL_DIGEST: 'success',
  TAX_DEADLINE: 'destructive',
  WEEKLY_REVENUE: 'muted',
  LOW_MARGIN: 'warning',
};

export function NotificationsPanel() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch('/api/sme/notifications', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: Notification[] }) => {
        setItems(d.items ?? []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  async function dismiss(id: string) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    await fetch(`/api/sme/notifications/${id}/read`, {
      method: 'POST',
      credentials: 'same-origin',
    }).catch(() => {});
  }

  if (!loaded || items.length === 0) return null;

  return (
    <div className="border-b border-border/40 px-4 py-3 md:px-10">
      <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground">
        <Bell className="h-3.5 w-3.5" />
        {items.length} new {items.length === 1 ? 'alert' : 'alerts'}
      </div>
      <div className="space-y-2">
        {items.slice(0, 4).map((n) => (
          <Card key={n.id} className="border-border/40 bg-surface-soft/60 ring-soft">
            <CardContent className="flex items-start gap-3 py-3 text-sm">
              <Badge variant={KIND_TONE[n.kind]} className="shrink-0">
                {KIND_LABEL[n.kind]}
              </Badge>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{n.title}</p>
                <p className="text-xs text-foreground/65">{n.body}</p>
              </div>
              <button
                onClick={() => dismiss(n.id)}
                aria-label="Dismiss"
                className="text-foreground/55 hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
