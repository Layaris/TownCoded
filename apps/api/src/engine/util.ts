import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export function sha256Hex(input: string): string {
  return bytesToHex(sha256(utf8ToBytes(input)));
}

export function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Secrets carry a recognizable prefix so leaked ones are easy to spot and scan for. */
export function newSecret(prefix: string, bytes = 32): string {
  return `${prefix}${base64url(randomBytes(bytes))}`;
}

/** Uniform random integer in [0, n). */
export function randomInt(n: number): number {
  if (n <= 0) return 0;
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}

/** Recovery codes: 4 groups of 5 unambiguous characters, easy to write down. */
export function newRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let s = '';
    for (let i = 0; i < 5; i++) s += alphabet[randomInt(alphabet.length)];
    groups.push(s);
  }
  return groups.join('-');
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{5})(?=.)/g, '$1-');
}

// ---------------------------------------------------------------------------
// Time zone helpers. The town lives on Europe/Rome time.

const partsCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    partsCache.set(tz, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function zonedParts(ts: number, tz: string): ZonedParts {
  const out: Record<string, string> = {};
  for (const p of fmt(tz).formatToParts(new Date(ts))) out[p.type] = p.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour),
    minute: Number(out.minute),
    second: Number(out.second),
    weekday: WEEKDAYS[out.weekday ?? 'Sun'] ?? 0,
  };
}

function offsetMs(ts: number, tz: string): number {
  const p = zonedParts(ts, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** UTC timestamp of a wall-clock time in `tz`. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, tz: string): number {
  const guess = Date.UTC(year, month - 1, day, hour);
  let ts = guess - offsetMs(guess, tz);
  ts = guess - offsetMs(ts, tz);
  return ts;
}

export function dayKey(ts: number, tz: string): string {
  const p = zonedParts(ts, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Next occurrence (strictly after `now`) of `weekday` at `hour`:00 in `tz`. */
/** Start of the next town day (local midnight). */
export function nextDayStart(now: number, tz: string): number {
  const p = zonedParts(now, tz);
  return zonedToUtc(p.year, p.month, p.day + 1, 0, tz);
}

export function nextWeekly(now: number, weekday: number, hour: number, tz: string): number {
  const p = zonedParts(now, tz);
  for (let add = 0; add <= 7; add++) {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + add));
    if (d.getUTCDay() !== weekday) continue;
    const ts = zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), hour, tz);
    if (ts > now) return ts;
  }
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + 7));
  return zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), hour, tz);
}

/** Start (Monday 00:00 in tz) of the week containing `now`. */
export function weekStart(now: number, tz: string): number {
  const p = zonedParts(now, tz);
  const back = (p.weekday + 6) % 7;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day - back));
  return zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, tz);
}

/**
 * Monday 00:00 in tz of the week `n` weeks after the one containing `now` (n = 1: when this week ends; n < 0:
 * earlier weeks). Calendar weeks, not 7 × 24 hours: the week of a clock change lasts 167 or 169 hours.
 */
export function weekStartAfter(now: number, n: number, tz: string): number {
  const p = zonedParts(weekStart(now, tz) + 12 * 3_600_000, tz);
  return zonedToUtc(p.year, p.month, p.day + 7 * n, 0, tz);
}

export function weekNumber(now: number, tz: string): number {
  return Math.floor((weekStart(now, tz) + 3 * 86_400_000) / (7 * 86_400_000));
}

/** Deterministic pastel color from a string (plot colors). */
export function colorFromTag(tag: string): string {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  return hslToHex(hue, 55, 62);
}

function hslToHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
