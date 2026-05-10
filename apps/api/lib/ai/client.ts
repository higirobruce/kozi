import Anthropic from '@anthropic-ai/sdk';

declare global {
  // eslint-disable-next-line no-var
  var __sme_anthropic__: Anthropic | undefined;
}

function buildClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY is not set. Add it to .env.local before calling Claude.',
    );
  }
  return new Anthropic({ apiKey });
}

/**
 * Lazy singleton — the Anthropic client is constructed on first access so
 * that importing this module never throws when the API key is absent
 * (e.g. during unit tests that don't reach a Claude code path).
 */
export const anthropic = new Proxy({} as Anthropic, {
  get(_target, prop, _receiver) {
    const client = (globalThis.__sme_anthropic__ ??= buildClient());
    const value = (client as unknown as Record<PropertyKey, unknown>)[prop as string];
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

/** Default model for SME narratives + chat. */
export const SME_MODEL = 'claude-opus-4-7';

/** Tags every API call so spend is attributable in the Anthropic console. */
export const SME_METADATA = { user_id: 'sme-assistant' } as const;

/**
 * Wrap a system-prompt string into the cache-control-friendly array form.
 * Repeated narratives within the 5-minute TTL hit the cache provided the
 * prompt is at least the model's caching minimum (4096 tokens on Opus 4.7).
 */
export function cachedSystem(text: string): Anthropic.Messages.TextBlockParam[] {
  return [
    {
      type: 'text',
      text,
      cache_control: { type: 'ephemeral' },
    },
  ];
}
