import { GENESIS_MS, RULES, TOWN_TIMEZONE } from './rules.js';

export interface Festival {
  id: 'yomise' | 'matsuri';
  name: { en: string; it: string };
  startsAt: number;
  endsAt: number;
  bonus: number;
}

function zoned(ts: number) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: TOWN_TIMEZONE, hourCycle: 'h23', weekday: 'short', hour: 'numeric' });
  const parts: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(ts))) parts[p.type] = p.value;
  return { weekday: parts.weekday ?? 'Sun', hour: Number(parts.hour ?? 0) };
}

/**
 * Festivals:
 * - Yomise (night market): every Saturday 19:00-24:00 town time.
 * - Matsuri: the first 3 days of every season.
 */
export function festivalAt(now: number): Festival | null {
  const seasonMs = RULES.seasonDays * 86_400_000;
  if (now >= GENESIS_MS) {
    const seasonStart = GENESIS_MS + Math.floor((now - GENESIS_MS) / seasonMs) * seasonMs;
    const end = seasonStart + 3 * 86_400_000;
    if (now < end) return { id: 'matsuri', name: { en: 'Season matsuri', it: 'Matsuri di stagione' }, startsAt: seasonStart, endsAt: end, bonus: RULES.festivalBonus };
  }
  const z = zoned(now);
  if (z.weekday === 'Sat' && z.hour >= 19) {
    const startsAt = now - ((z.hour - 19) * 3_600_000 + (now % 3_600_000));
    return { id: 'yomise', name: { en: 'Yomise night market', it: 'Mercatino notturno yomise' }, startsAt, endsAt: startsAt + 5 * 3_600_000, bonus: RULES.festivalBonus };
  }
  return null;
}
