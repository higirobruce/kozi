'use client';

import { useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function AdminLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') ?? '/admin';

  const [key, setKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ key }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Login failed');
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Input
        type="password"
        autoComplete="off"
        placeholder="ADMIN_KEY"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        required
        autoFocus
      />
      <Button type="submit" disabled={submitting || !key} className="w-full">
        {submitting ? 'Signing in…' : 'Sign in'}
      </Button>
      {error && (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/15 px-3 py-2 text-xs text-destructive-foreground">
          {error === 'UNAUTHORIZED' ? 'That key is not valid.' : error}
        </p>
      )}
    </form>
  );
}
