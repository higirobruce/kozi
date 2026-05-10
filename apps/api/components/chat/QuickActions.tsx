'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Landmark,
  Receipt,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ACTIONS: Array<{ label: string; prompt: string; icon: React.ElementType }> = [
  { label: 'Income', icon: ArrowDownLeft, prompt: 'Record an income — ' },
  { label: 'Expense', icon: ArrowUpRight, prompt: 'Record an expense — ' },
  { label: 'Report', icon: BarChart3, prompt: 'Show me this month’s P&L' },
  { label: 'Invoice', icon: Receipt, prompt: 'Create an invoice — customer:  items:' },
  { label: 'Tax', icon: CalendarDays, prompt: 'What is my current tax position?' },
  { label: 'Loan', icon: Landmark, prompt: 'Am I ready for a bank loan?' },
];

export function QuickActions({
  onPick,
  disabled,
}: {
  onPick: (prompt: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {ACTIONS.map(({ label, icon: Icon, prompt }) => (
        <button
          key={label}
          type="button"
          disabled={disabled}
          onClick={() => onPick(prompt)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border border-border/40 bg-surface-soft/50 px-3 py-1.5 text-xs text-foreground/80 transition',
            'hover:bg-surface-soft hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}
