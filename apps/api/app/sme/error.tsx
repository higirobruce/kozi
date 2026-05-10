'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function SMEError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[sme-error]', error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md space-y-3 text-center">
        <h1 className="text-lg font-semibold">The chat couldn’t load.</h1>
        <p className="text-sm text-muted-foreground">
          Refresh the page, or sign out and back in. If you keep seeing this, screenshot the page
          and send it to support.
        </p>
        {error.digest && (
          <p className="font-mono text-[11px] text-muted-foreground">ref: {error.digest}</p>
        )}
        <Button onClick={() => reset()}>Retry</Button>
      </div>
    </main>
  );
}
