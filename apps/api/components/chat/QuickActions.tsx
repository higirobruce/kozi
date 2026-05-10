'use client';

import { Button } from '@/components/ui/button';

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
        <Button
          key={a.label}
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => onPick(a.prompt)}
          className="rounded-full"
          type="button"
        >
          <span className="mr-1">{a.emoji}</span> {a.label}
        </Button>
      ))}
    </div>
  );
}
