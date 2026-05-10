'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PersonaAvatar } from '@/components/persona/PersonaAvatar';

type Sector = 'TRADE' | 'SERVICE' | 'AGRICULTURE' | 'MANUFACTURING' | 'HOSPITALITY' | 'OTHER';

type State = {
  name: string;
  sector: Sector | null;
  rdbNumber: string;
  tinNumber: string;
  vatRegistered: boolean | null;
};

type Step = 'name' | 'sector' | 'rdb' | 'tin' | 'vat' | 'submitting';

const SECTORS: Array<{ value: Sector; label: string; emoji: string }> = [
  { value: 'TRADE', label: 'Retail / Trade', emoji: '🛒' },
  { value: 'SERVICE', label: 'Services', emoji: '🔧' },
  { value: 'AGRICULTURE', label: 'Agriculture', emoji: '🌾' },
  { value: 'MANUFACTURING', label: 'Manufacturing', emoji: '🏭' },
  { value: 'HOSPITALITY', label: 'Hospitality', emoji: '🍽' },
  { value: 'OTHER', label: 'Other', emoji: '🔄' },
];

export function OnboardingFlow() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('name');
  const [state, setState] = useState<State>({
    name: '',
    sector: null,
    rdbNumber: '',
    tinNumber: '',
    vatRegistered: null,
  });
  const [error, setError] = useState<string | null>(null);

  async function submit(final: State) {
    setStep('submitting');
    setError(null);
    try {
      const res = await fetch('/api/sme/business/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          name: final.name,
          sector: final.sector,
          rdbNumber: final.rdbNumber || undefined,
          tinNumber: final.tinNumber || undefined,
          vatRegistered: final.vatRegistered ?? false,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Could not create business');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
      setStep('vat');
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col gap-5 px-4 py-12">
      <header className="flex flex-col items-center gap-3 text-center">
        <PersonaAvatar initial="D" size="md" />
        <div>
          <h1 className="font-display text-3xl">Welcome</h1>
          <p className="text-sm text-foreground/65">
            A few quick details so we can set up your business.
          </p>
        </div>
      </header>

      {step === 'name' && (
        <BubbleForm
          prompt="What is your business called?"
          onSubmit={(e) => {
            e.preventDefault();
            if (!state.name.trim()) return;
            setStep('sector');
          }}
        >
          <Input
            value={state.name}
            onChange={(e) => setState((s) => ({ ...s, name: e.target.value }))}
            placeholder="e.g. Boutique Inka"
            autoFocus
            required
          />
          <NextButton disabled={!state.name.trim()} />
        </BubbleForm>
      )}

      {step === 'sector' && (
        <Bubble prompt="What kind of business is it?">
          <div className="grid grid-cols-2 gap-2">
            {SECTORS.map((s) => (
              <Button
                key={s.value}
                variant={state.sector === s.value ? 'default' : 'secondary'}
                onClick={() => {
                  setState((prev) => ({ ...prev, sector: s.value }));
                  setStep('rdb');
                }}
                type="button"
                className="justify-start"
              >
                <span className="mr-1">{s.emoji}</span>
                {s.label}
              </Button>
            ))}
          </div>
        </Bubble>
      )}

      {step === 'rdb' && (
        <BubbleForm
          prompt="Is your business registered with RDB? (optional)"
          onSubmit={(e) => {
            e.preventDefault();
            setStep('tin');
          }}
        >
          <Input
            value={state.rdbNumber}
            onChange={(e) => setState((s) => ({ ...s, rdbNumber: e.target.value }))}
            placeholder="RDB number — leave empty if not registered"
          />
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setStep('tin')}>
              Skip
            </Button>
            <NextButton disabled={false} />
          </div>
        </BubbleForm>
      )}

      {step === 'tin' && (
        <BubbleForm
          prompt="Do you have a TIN with RRA? (optional)"
          onSubmit={(e) => {
            e.preventDefault();
            setStep('vat');
          }}
        >
          <Input
            value={state.tinNumber}
            onChange={(e) => setState((s) => ({ ...s, tinNumber: e.target.value }))}
            placeholder="TIN — leave empty if you don't have one yet"
          />
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setStep('vat')}>
              Skip
            </Button>
            <NextButton disabled={false} />
          </div>
        </BubbleForm>
      )}

      {step === 'vat' && (
        <Bubble prompt="Are you VAT-registered with RRA?">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              onClick={() => {
                const next = { ...state, vatRegistered: true };
                setState(next);
                void submit(next);
              }}
            >
              Yes, VAT-registered
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const next = { ...state, vatRegistered: false };
                setState(next);
                void submit(next);
              }}
            >
              No
            </Button>
          </div>
          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </Bubble>
      )}

      {step === 'submitting' && (
        <Card>
          <CardContent className="flex items-center gap-3 py-6 text-sm">
            <span className="h-2 w-2 animate-ping rounded-full bg-primary" />
            Saving your business…
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Bubble({ prompt, children }: { prompt: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-3 py-4">
        <p className="text-sm font-medium">{prompt}</p>
        {children}
      </CardContent>
    </Card>
  );
}

function BubbleForm({
  prompt,
  onSubmit,
  children,
}: {
  prompt: string;
  onSubmit: (e: FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="py-4">
        <p className="mb-3 text-sm font-medium">{prompt}</p>
        <form onSubmit={onSubmit} className="space-y-3">
          {children}
        </form>
      </CardContent>
    </Card>
  );
}

function NextButton({ disabled }: { disabled: boolean }) {
  return (
    <Button type="submit" disabled={disabled} className="flex-1">
      Continue
    </Button>
  );
}
