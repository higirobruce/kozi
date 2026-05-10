'use client';

import Link from 'next/link';
import { Calendar, FileText, Home, Receipt, TrendingUp } from 'lucide-react';

const NAV = [
  { label: 'Chat', href: '/sme', icon: Home },
  { label: 'Report', href: '/sme?action=report', icon: TrendingUp },
  { label: 'Tax', href: '/sme?action=tax', icon: Calendar },
  { label: 'Invoice', href: '/sme?action=invoice', icon: Receipt },
  { label: 'Loan', href: '/sme?action=loan', icon: FileText },
];

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/95 backdrop-blur md:hidden">
      {NAV.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] text-muted-foreground hover:text-foreground"
        >
          <item.icon className="h-5 w-5" />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
