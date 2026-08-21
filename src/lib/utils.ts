import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatDistanceToNow } from 'date-fns';
import { CURRENCY } from './constants';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ---------- money (stored as paise everywhere; formatted per currency) ----------

const LOCALES: Record<string, string> = { INR: 'en-IN', USD: 'en-US', AED: 'en-AE' };

export function formatMoney(paise: number, currency: string = CURRENCY, compact = false): string {
  const amount = paise / 100;
  try {
    return new Intl.NumberFormat(LOCALES[currency] ?? 'en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: compact ? 0 : amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export const toPaise = (rupees: number) => Math.round(rupees * 100);

// ---------- dates (displayed in event timezone / IST wall clock) ----------

export const DISPLAY_TZ = 'Asia/Kolkata';

function fmtInTZ(date: Date, tz: string, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: tz, ...opts }).format(date);
}

function dateKey(date: Date, tz: string): string {
  return fmtInTZ(date, tz, { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function formatEventDate(startAt: Date, endAt?: Date | null, tz = DISPLAY_TZ): string {
  const day = fmtInTZ(startAt, tz, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  if (endAt && dateKey(endAt, tz) !== dateKey(startAt, tz)) {
    return `${fmtInTZ(startAt, tz, { day: '2-digit', month: 'short' })} – ${fmtInTZ(endAt, tz, { day: '2-digit', month: 'short', year: 'numeric' })}`;
  }
  return day;
}

export function formatEventTime(startAt: Date, endAt?: Date | null, tz = DISPLAY_TZ): string {
  const t = fmtInTZ(startAt, tz, { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  if (endAt && dateKey(endAt, tz) === dateKey(startAt, tz) && endAt.getTime() > startAt.getTime()) {
    return `${t} – ${fmtInTZ(endAt, tz, { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}`;
  }
  return t;
}

export function humanDay(startAt: Date, tz = DISPLAY_TZ): string {
  const today = dateKey(new Date(), tz);
  const key = dateKey(startAt, tz);
  if (key === today) return 'Today';
  const tomorrow = new Date(Date.now() + 86_400_000);
  if (key === dateKey(tomorrow, tz)) return 'Tomorrow';
  return fmtInTZ(startAt, tz, { weekday: 'short', day: '2-digit', month: 'short' });
}

export function timeAgo(date: Date): string {
  return formatDistanceToNow(date, { addSuffix: true });
}

// ---------- ids & slugs ----------

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export function makeOrderNo(): string {
  const block = Math.random().toString(36).slice(2, 6).toUpperCase();
  const block2 = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `GZ-${block}${block2}`;
}

export function makeTicketNo(): string {
  const a = Math.random().toString(36).slice(2, 6).toUpperCase();
  const b = Math.random().toString(36).slice(2, 4).toUpperCase();
  const c = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `GZT-${a}-${b}${c}`;
}

export function makeSupportNo(): string {
  return `SUP-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function makeRef(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ---------- misc ----------

export function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  return [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Deterministic 32-bit hash of a string (used for ASCII art seeds). */
export function hashCode(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 PRNG seeded by a string — deterministic per input. */
export function seededRandom(seed: string): () => number {
  let a = hashCode(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
