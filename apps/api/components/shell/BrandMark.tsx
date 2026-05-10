'use client';

/**
 * Brand mark — "SME" set in a display face with a subtle dot accent, mirroring
 * the reference's "DO.er" treatment. Kept inline so it tracks the cream
 * foreground colour automatically.
 */
export function BrandMark({ subtitle = 'finance' }: { subtitle?: string }) {
  return (
    <div className="flex flex-col gap-0.5 leading-none">
      <span className="font-display text-3xl tracking-tight">SME</span>
      <span className="self-end text-xs uppercase tracking-[0.32em] text-muted-foreground">
        .{subtitle}
      </span>
    </div>
  );
}
