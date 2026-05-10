'use client';

import { cn } from '@/lib/utils';

/**
 * CSS-only persona avatar — a soft amber halo with the persona initial in
 * a serif display face. Sized via the `size` prop. When you eventually
 * have a real portrait, swap the inner div for an `<Image src=…>`; the
 * halo wrapper stays the same.
 */
export function PersonaAvatar({
  initial = 'D',
  size = 'lg',
  className,
}: {
  initial?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizes: Record<string, string> = {
    sm: 'h-8 w-8 text-sm',
    md: 'h-10 w-10 text-base',
    lg: 'h-32 w-32 text-4xl',
    xl: 'h-44 w-44 text-5xl',
  };

  return (
    <div className={cn('relative inline-flex', className)}>
      {/* Outer ambient glow */}
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 -z-10 rounded-full blur-2xl',
          'bg-[radial-gradient(circle_at_center,hsl(var(--halo)/0.55),transparent_65%)]',
        )}
      />
      <div
        className={cn(
          'relative grid place-items-center rounded-full font-display tracking-tight',
          'bg-gradient-to-br from-[hsl(var(--halo))] via-[hsl(36_45%_82%)] to-[hsl(282_24%_28%)]',
          'text-bubble-agent shadow-[inset_0_0_18px_rgba(0,0,0,0.25)]',
          sizes[size],
        )}
      >
        <span className="drop-shadow-sm">{initial}</span>
      </div>
    </div>
  );
}
