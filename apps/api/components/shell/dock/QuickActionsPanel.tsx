'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Landmark,
  Receipt,
} from 'lucide-react';

const ACTIONS: Array<{
  label: string;
  prompt: string;
  description: string;
  icon: React.ElementType;
}> = [
  {
    label: 'Record income',
    prompt: 'Record an income — ',
    description: 'Money received',
    icon: ArrowDownLeft,
  },
  {
    label: 'Record expense',
    prompt: 'Record an expense — ',
    description: 'Money spent',
    icon: ArrowUpRight,
  },
  {
    label: 'P&L report',
    prompt: 'Show me this month’s P&L',
    description: 'Monthly summary + Claude narrative',
    icon: BarChart3,
  },
  {
    label: 'Create invoice',
    prompt: 'Create an invoice — customer:  items:',
    description: 'Generate a billable invoice',
    icon: Receipt,
  },
  {
    label: 'Tax position',
    prompt: 'What is my current tax position?',
    description: 'Upcoming RRA deadlines',
    icon: CalendarDays,
  },
  {
    label: 'Loan readiness',
    prompt: 'Am I ready for a bank loan?',
    description: 'Score + lender recommendations',
    icon: Landmark,
  },
];

export function QuickActionsPanel({
  onPick,
  disabled,
}: {
  onPick: (prompt: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-1">
      <h3 className="px-2 pb-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        Quick actions
      </h3>
      <ul className="space-y-0.5">
        {ACTIONS.map(({ label, prompt, description, icon: Icon }) => (
          <li key={label}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(prompt)}
              className="flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-surface-base/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-base/60">
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">
                  {label}
                </span>
                <span className="block truncate text-[11px] text-foreground/55">
                  {description}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
