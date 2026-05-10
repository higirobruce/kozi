'use client';

import { cn } from '@/lib/utils';

const ACTIONS: Array<{ label: string; prompt: string; emoji: string }> = [
  { label: 'Income', emoji: '➕', prompt: 'Record an income — ' },
  { label: 'Expense', emoji: '➖', prompt: 'Record an expense — ' },
  { label: 'Report', emoji: '📊', prompt: 'Show me this month’s P&L' },
  { label: 'Invoice', emoji: '🧾', prompt: 'Create an invoice — customer:  items:' },
  { label: 'Tax', emoji: '📅', prompt: 'What is my current tax position?' },
  { label: 'Loan', emoji: '🏦', prompt: 'Am I ready for a bank loan?' },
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
      {ACTIONS.map((a) => (
        <button
          key={a.label}
          type="button"
          disabled={disabled}
          onClick={() => onPick(a.prompt)}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border border-border/40 bg-surface-soft/50 px-3 py-1 text-xs text-foreground/80 transition',
            'hover:bg-surface-soft hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          <span>{a.emoji}</span> {a.label}
        </button>
      ))}
    </div>
  );
}
