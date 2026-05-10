import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { BrandMark } from '@/components/shell/BrandMark';
import { PersonaAvatar } from '@/components/persona/PersonaAvatar';

export default function HomePage() {
  return (
    <main className="grid min-h-screen grid-cols-1 items-center justify-items-center gap-8 px-6 py-12 lg:grid-cols-2 lg:gap-12 lg:px-20">
      <section className="max-w-md space-y-6 text-balance lg:justify-self-end">
        <BrandMark />
        <h1 className="font-display text-4xl leading-tight tracking-tight md:text-5xl">
          Run your business with clarity.
        </h1>
        <p className="text-foreground/70">
          A finance assistant for Rwandan SMEs — record income and expenses, get monthly P&amp;L
          summaries, monitor RRA tax deadlines, and prepare loan packages, all in chat.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/login" className={buttonVariants({ size: 'lg' })}>
            Sign in
          </Link>
          <Link href="/login" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Start a business →
          </Link>
        </div>
        <p className="text-xs text-foreground/55">
          In development, the OTP <code className="font-mono">123456</code> accepts for any phone.
        </p>
      </section>

      <section className="hidden flex-col items-center gap-3 lg:flex">
        <PersonaAvatar initial="D" size="xl" className="glow-halo" />
        <p className="font-display text-2xl tracking-wide">Diane</p>
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
          Finance Assistant
        </p>
      </section>
    </main>
  );
}
