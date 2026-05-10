'use client';

import { useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandMark } from '@/components/shell/BrandMark';
import { PersonaAvatar } from '@/components/persona/PersonaAvatar';

type Step = 'phone' | 'code';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') ?? '/sme';

  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  async function sendOtp(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Failed to send code');
      setHint(json.devHint ?? null);
      setPhone(json.phone ?? phone);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyOtp(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Invalid code');
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-sm space-y-6 rounded-3xl border border-border/40 bg-surface-soft/50 p-8 ring-soft backdrop-blur">
      <div className="flex flex-col items-center gap-3 text-center">
        <PersonaAvatar initial="D" size="md" />
        <BrandMark />
        <div className="space-y-1">
          <h1 className="font-display text-2xl">Sign in</h1>
          <p className="text-sm text-foreground/65">
            {step === 'phone'
              ? 'Enter your Rwandan mobile number to receive a verification code.'
              : `Enter the 6-digit code we sent to ${phone}`}
          </p>
        </div>
      </div>

      {step === 'phone' ? (
        <form onSubmit={sendOtp} className="space-y-3">
          <Input
            type="tel"
            inputMode="tel"
            placeholder="0788 123 456"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            autoFocus
          />
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Sending…' : 'Send code'}
          </Button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="space-y-3">
          <Input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            required
            autoFocus
          />
          <Button type="submit" disabled={submitting || code.length !== 6} className="w-full">
            {submitting ? 'Verifying…' : 'Verify and continue'}
          </Button>
          <button
            type="button"
            onClick={() => setStep('phone')}
            className="block w-full text-center text-xs text-muted-foreground hover:underline"
          >
            ← change phone number
          </button>
        </form>
      )}

      {error && (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/15 px-3 py-2 text-xs text-destructive-foreground">
          {error}
        </p>
      )}
      {hint && step === 'code' && (
        <p className="rounded-2xl border border-accent/30 bg-accent/10 px-3 py-2 text-[11px] text-accent-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
