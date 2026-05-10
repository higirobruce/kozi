'use client';

import Link from 'next/link';
import { Calendar, FileText, Home, Receipt, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { humanCategory } from '@/lib/format';
import { SubscriptionBadge, type SubscriptionSummary } from './SubscriptionBadge';

const NAV: Array<{ label: string; href: string; icon: React.ElementType }> = [
  { label: 'Chat', href: '/sme', icon: Home },
  { label: 'Reports', href: '/sme?action=report', icon: TrendingUp },
  { label: 'Tax', href: '/sme?action=tax', icon: Calendar },
  { label: 'Invoices', href: '/sme?action=invoice', icon: Receipt },
  { label: 'Loan readiness', href: '/sme?action=loan', icon: FileText },
];

export function Sidebar({
  businessName,
  sector,
  phone,
  subscription,
}: {
  businessName: string;
  sector: string;
  phone: string;
  subscription: SubscriptionSummary;
}) {
  return (
    <aside className="hidden w-64 shrink-0 border-r bg-muted/30 md:flex md:flex-col">
      <div className="border-b px-4 py-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Business</p>
        <p className="mt-1 truncate text-sm font-semibold" title={businessName}>
          {businessName}
        </p>
        <p className="text-[11px] text-muted-foreground">{humanCategory(sector)}</p>
        <div className="mt-3">
          <SubscriptionBadge subscription={subscription} />
        </div>
      </div>

      <nav className="flex-1 px-2 py-3">
        {NAV.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={cn(
              'mb-1 flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground',
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="border-t px-4 py-3 text-[11px] text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{phone}</span>
      </div>
    </aside>
  );
}
