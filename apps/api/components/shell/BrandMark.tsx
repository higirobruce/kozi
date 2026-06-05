'use client';

/**
 * Brand mark — "Kozi" set in a display face with a subtle dot accent, mirroring
 * the reference's "DO.er" treatment. Kept inline so it tracks the cream
 * foreground colour automatically.
 */
export function BrandMark({ subtitle = 'business os' }: { subtitle?: string }) {
  return (
    <div className="flex flex-col gap-0.5 leading-none">
      <span className="font-display text-3xl tracking-tight">Kozi</span>
      <span className="self-end text-xs uppercase tracking-[0.32em] text-muted-foreground">
        .{subtitle}
      </span>
    </div>
  );
}
