'use client';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { CardDispatcher } from '@/components/cards/CardDispatcher';
import type { ChatMessage } from '@/lib/chat/types';

const inlineMarkdown = (input: string): React.ReactNode[] => {
  // Minimal inline parser: handles **bold** and *italic* + line breaks.
  // We deliberately keep this tiny — no third-party markdown dep.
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
          isHeading && 'mt-2 font-semibold',
          line === '' && 'h-2',
        )}
      >
        {inlineMarkdown(trimmed)}
      </p>
    );
  });
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  const isAgent = message.role === 'agent';

  return (
    <div className={cn('flex w-full', isAgent ? 'justify-start' : 'justify-end')}>
      <div
        className={cn(
          'flex max-w-[92%] flex-col gap-3 md:max-w-[85%]',
          isAgent ? 'items-start' : 'items-end',
        )}
      >
        {message.cards.length > 0 && (
          <div className="w-full space-y-3">
            {message.cards.map((card, i) => (
              <CardDispatcher key={i} card={card} />
            ))}
          </div>
        )}

        {(message.text || message.status === 'streaming') && (
          <div
            className={cn(
              'rounded-2xl px-4 py-3 text-sm shadow-sm',
              isAgent
                ? 'bg-muted text-foreground'
                : 'bg-primary text-primary-foreground',
            )}
          >
            {message.text ? (
              <div className="space-y-1">{renderText(message.text)}</div>
            ) : message.status === 'streaming' ? (
              <Skeleton className="h-4 w-32" />
            ) : null}
          </div>
        )}

        {message.status === 'error' && message.errorMessage && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {message.errorMessage}
          </div>
        )}

        {message.usage && isAgent && (
          <div className="text-[10px] text-muted-foreground">
            {message.usage.inputTokens.toLocaleString()} in •{' '}
            {message.usage.outputTokens.toLocaleString()} out
            {message.usage.cacheRead
              ? ` • ${message.usage.cacheRead.toLocaleString()} cached`
              : ''}
          </div>
        )}
      </div>
    </div>
  );
}
