export function fmtRwf(n: number | string | null | undefined): string {
  if (n == null) return '—';
  const num = typeof n === 'number' ? n : Number(n);
  if (Number.isNaN(num)) return '—';
  return `${Math.round(num).toLocaleString('en-US')} RWF`;
}

export function fmtPct(n: number | null | undefined, signed = false): string {
  if (n == null || Number.isNaN(n)) return '—';
  const rounded = Math.round(n * 10) / 10;
  const prefix = signed && rounded > 0 ? '+' : '';
  return `${prefix}${rounded.toFixed(1)}%`;
}

export function humanCategory(category: string): string {
  return category
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function fmtDate(d: string | Date | null | undefined, fallback = '—'): string {
  if (!d) return fallback;
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString('en-GB');
}
