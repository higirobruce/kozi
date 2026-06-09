'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Factory,
  MoreHorizontal,
  ShoppingBag,
  Sprout,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BrandMark } from '@/components/shell/BrandMark';

type Sector = 'TRADE' | 'SERVICE' | 'AGRICULTURE' | 'MANUFACTURING' | 'HOSPITALITY' | 'OTHER';

type State = {
  name: string;
  sector: Sector | null;
  rdbNumber: string;
  tinNumber: string;
  vatRegistered: boolean | null;
};

type Step = 'name' | 'sector' | 'rdb' | 'tin' | 'vat' | 'review' | 'submitting';

// Linear order used to step backwards. 'submitting' is excluded (not navigable).
const STEP_ORDER: Step[] = ['name', 'sector', 'rdb', 'tin', 'vat', 'review'];

const SECTORS: Array<{ value: Sector; label: string; icon: React.ElementType }> = [
  { value: 'TRADE', label: 'Retail / Trade', icon: ShoppingBag },
  { value: 'SERVICE', label: 'Services', icon: Wrench },
  { value: 'AGRICULTURE', label: 'Agriculture', icon: Sprout },
  { value: 'MANUFACTURING', label: 'Manufacturing', icon: Factory },
  { value: 'HOSPITALITY', label: 'Hospitality', icon: UtensilsCrossed },
  { value: 'OTHER', label: 'Other', icon: MoreHorizontal },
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

  const canGoBack = step !== 'name' && step !== 'submitting';
  function goBack() {
    setError(null);
    const idx = STEP_ORDER.indexOf(step);
    if (idx > 0) setStep(STEP_ORDER[idx - 1]!);
  }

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
      setStep('review');
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col gap-5 px-4 py-12">
      {canGoBack && (
        <button
          type="button"
          onClick={goBack}
          className="self-start text-sm text-muted-foreground hover:underline"
        >
          ← Back
        </button>
      )}

      <header className="flex flex-col items-center gap-3 text-center">
        <BrandMark />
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
            {SECTORS.map(({ value, label, icon: Icon }) => (
              <Button
                key={value}
                variant={state.sector === value ? 'default' : 'secondary'}
                onClick={() => {
                  setState((prev) => ({ ...prev, sector: value }));
                  setStep('rdb');
                }}
                type="button"
                className="justify-start"
              >
                <Icon className="mr-2 h-4 w-4" />
                {label}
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
                setState((s) => ({ ...s, vatRegistered: true }));
                setStep('review');
              }}
            >
              Yes, VAT-registered
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setState((s) => ({ ...s, vatRegistered: false }));
                setStep('review');
              }}
            >
              No
            </Button>
          </div>
        </Bubble>
      )}

      {step === 'review' && (
        <Bubble prompt="Does this look right? You can go back and change anything before we set up your business.">
          <dl className="divide-y divide-border/40 rounded-xl border border-border/40 bg-background/40 text-sm">
            <ReviewRow label="Business name" value={state.name} onEdit={() => setStep('name')} />
            <ReviewRow
              label="Sector"
              value={SECTORS.find((s) => s.value === state.sector)?.label ?? '—'}
              onEdit={() => setStep('sector')}
            />
            <ReviewRow
              label="RDB number"
              value={state.rdbNumber.trim() || 'Not provided'}
              onEdit={() => setStep('rdb')}
            />
            <ReviewRow
              label="TIN"
              value={state.tinNumber.trim() || 'Not provided'}
              onEdit={() => setStep('tin')}
            />
            <ReviewRow
              label="VAT-registered"
              value={state.vatRegistered ? 'Yes' : 'No'}
              onEdit={() => setStep('vat')}
            />
          </dl>
          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
          <Button type="button" className="w-full" onClick={() => void submit(state)}>
            Confirm &amp; create
          </Button>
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

function ReviewRow({
  label,
  value,
  onEdit,
}: {
  label: string;
  value: string;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-medium">{value}</p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="shrink-0 text-xs text-muted-foreground hover:underline"
      >
        Edit
      </button>
    </div>
  );
}

function NextButton({ disabled }: { disabled: boolean }) {
  return (
    <Button type="submit" disabled={disabled} className="flex-1">
      Continue
    </Button>
  );
}
