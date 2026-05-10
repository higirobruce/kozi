'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[error-boundary]', error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md space-y-3 text-center">
        <h1 className="text-xl font-semibold">Something went wrong.</h1>
        <p className="text-sm text-muted-foreground">
          Please try again. If the problem persists, sign out and back in, or contact support.
        </p>
        {error.digest && (
          <p className="font-mono text-[11px] text-muted-foreground">ref: {error.digest}</p>
        )}
        <Button onClick={() => reset()}>Try again</Button>
      </div>
    </main>
  );
}
