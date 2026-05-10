import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { BrandMark } from '@/components/shell/BrandMark';

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="max-w-xl space-y-6 text-balance text-center">
        <div className="flex justify-center">
          <BrandMark />
        </div>
        <h1 className="font-display text-4xl leading-tight tracking-tight md:text-5xl">
          Run your business with clarity.
        </h1>
        <p className="text-foreground/70">
          A finance assistant for Rwandan SMEs — record income and expenses, get monthly P&amp;L
          summaries, monitor RRA tax deadlines, and prepare loan packages, all in chat.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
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
    </main>
  );
}
