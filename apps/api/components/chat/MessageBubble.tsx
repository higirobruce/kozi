'use client';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { CardDispatcher } from '@/components/cards/CardDispatcher';
import type { ChatMessage } from '@/lib/chat/types';

const inlineMarkdown = (input: string): React.ReactNode[] => {
  const segments: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIdx) segments.push(input.slice(lastIdx, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      segments.push(<strong key={`b-${key++}`}>{token.slice(2, -2)}</strong>);
    } else {
      segments.push(<em key={`i-${key++}`}>{token.slice(1, -1)}</em>);
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < input.length) segments.push(input.slice(lastIdx));
  return segments;
};

function renderText(text: string): React.ReactNode {
  return text.split('\n').map((line, i) => {
    const trimmed = line.replace(/^### /, '').replace(/^## /, '').replace(/^# /, '');
    const isHeading = /^#{1,3} /.test(line);
    return (
      <p
        key={i}
        className={cn(
          'whitespace-pre-wrap leading-relaxed',
          isHeading && 'mt-2 font-display text-base font-medium',
          line === '' && 'h-2',
        )}
      >
        {inlineMarkdown(trimmed)}
      </p>
    );
  });
}

export function MessageBubble({
  message,
  onAction,
  actionsDisabled,
}: {
  message: ChatMessage;
  onAction?: (text: string) => void;
  actionsDisabled?: boolean;
}) {
  const isAgent = message.role === 'agent';

  // Confirm cards (a transaction batch, or a tax filing) carry their own
  // Save/Cancel pair. A transaction batch confirms as a unit, so only the last
  // such card is live. (MessageBubble only receives `onAction` at all for the
  // latest message, so older cards are never live.)
  const isActionable = (kind: string) => kind === 'CONFIRM_TXN' || kind === 'CONFIRM_TAX_FILING';
  const lastConfirmIdx = message.cards.reduce(
    (last, c, i) => (isActionable(c.kind) ? i : last),
    -1,
  );

  return (
    <div className={cn('flex w-full', isAgent ? 'justify-start' : 'justify-end')}>
      <div
        className={cn(
          'flex max-w-[92%] flex-col gap-3 md:max-w-[78%]',
          isAgent ? 'items-start' : 'items-end',
        )}
      >
        {message.cards.length > 0 && (
          <div className="w-full space-y-3">
            {message.cards.map((card, i) => (
              <CardDispatcher
                key={i}
                card={card}
                onAction={i === lastConfirmIdx ? onAction : undefined}
                actionsDisabled={actionsDisabled}
              />
            ))}
          </div>
        )}

        {(message.text || message.status === 'streaming') && (
          <div
            className={cn(
              'rounded-3xl px-5 py-3 text-sm leading-relaxed shadow-sm ring-soft',
              isAgent
                ? 'bg-bubble-agent text-bubble-agent-foreground'
                : 'bg-bubble-user text-bubble-user-foreground',
            )}
          >
            {message.text ? (
              <div className="space-y-1">{renderText(message.text)}</div>
            ) : message.status === 'streaming' ? (
              <Skeleton className="h-4 w-32 bg-foreground/10" />
            ) : null}
          </div>
        )}

        {message.status === 'error' && message.errorMessage && (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs text-destructive-foreground">
            {message.errorMessage}
          </div>
        )}

        {/* Token usage is developer telemetry — never shown to end users in
            production. Toggle with NEXT_PUBLIC_SHOW_TOKENS=1 in dev. */}
        {isAgent &&
          message.usage?.inputTokens != null &&
          process.env.NEXT_PUBLIC_SHOW_TOKENS === '1' && (
            <div className="text-[10px] tabular-nums text-muted-foreground/80">
              {message.usage.inputTokens.toLocaleString()} in ·{' '}
              {(message.usage.outputTokens ?? 0).toLocaleString()} out
              {message.usage.cacheRead
                ? ` · ${message.usage.cacheRead.toLocaleString()} cached`
                : ''}
            </div>
          )}
      </div>
    </div>
  );
}
