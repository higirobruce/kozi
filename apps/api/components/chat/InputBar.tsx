'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Mic, Plus } from 'lucide-react';
import { QuickActions } from './QuickActions';

export function InputBar({
  onSend,
  disabled,
}: {
  onSend: (text: string) => void;
  disabled: boolean;
}) {
  const [value, setValue] = useState('');

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="px-4 pb-4 pt-3 md:px-10 md:pb-8">
      <QuickActions
        disabled={disabled}
        onPick={(prompt) => {
          if (disabled) return;
          onSend(prompt);
        }}
      />

      <form
        onSubmit={submit}
        className="mt-3 flex items-end gap-2 rounded-full bg-bubble-user px-4 py-2 text-bubble-user-foreground shadow-lg ring-soft"
      >
        <button
          type="button"
          aria-label="Attach"
          className="grid h-9 w-9 place-items-center rounded-full text-bubble-user-foreground/70 hover:bg-bubble-user-foreground/5"
        >
          <Plus className="h-4 w-4" />
        </button>

        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder="Type a message…"
          className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-1 py-2 text-sm leading-snug text-bubble-user-foreground placeholder:text-bubble-user-foreground/50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
        />

        <button
          type="button"
          aria-label="Voice input (coming soon)"
          className="grid h-9 w-9 place-items-center rounded-full text-bubble-user-foreground/70 hover:bg-bubble-user-foreground/5"
        >
          <Mic className="h-4 w-4" />
        </button>

        <button
          type="submit"
          disabled={disabled || !value.trim()}
          aria-label="Send"
          className="grid h-9 w-9 place-items-center rounded-full bg-bubble-agent text-bubble-agent-foreground transition hover:bg-bubble-agent/90 disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
