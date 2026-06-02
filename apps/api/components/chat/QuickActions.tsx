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

// `fill` actions need the user to finish the sentence (an amount, a customer),
// so they prefill the input box. `send` actions are complete prompts and fire
// immediately.
type QuickAction = {
  label: string;
  prompt: string;
  icon: React.ElementType;
  mode: 'send' | 'fill';
};

const ACTIONS: QuickAction[] = [
  { label: 'Income', icon: ArrowDownLeft, prompt: 'I received ', mode: 'fill' },
  { label: 'Expense', icon: ArrowUpRight, prompt: 'I paid ', mode: 'fill' },
  { label: 'Report', icon: BarChart3, prompt: 'Show me this month’s P&L', mode: 'send' },
  { label: 'Invoice', icon: Receipt, prompt: 'Create an invoice for ', mode: 'fill' },
  { label: 'Tax', icon: CalendarDays, prompt: 'What is my current tax position?', mode: 'send' },
  { label: 'Loan', icon: Landmark, prompt: 'Am I ready for a bank loan?', mode: 'send' },
];

export function QuickActions({
  onPick,
  disabled,
}: {
  onPick: (prompt: string, mode: 'send' | 'fill') => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {ACTIONS.map(({ label, icon: Icon, prompt, mode }) => (
        <button
          key={label}
          type="button"
          disabled={disabled}
          onClick={() => onPick(prompt, mode)}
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
