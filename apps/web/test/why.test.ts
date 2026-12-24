import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/api';
import { whyNot } from '../src/why';
import { en } from '../src/words/en';
import { it as italian } from '../src/words/it';

/** Refusals that only a request written by hand, an AI or the admin can meet: the pages never ask for such things. */
const NEVER_SHOWN = new Set([
  'already_bet', 'bad_action', 'block_not_found', 'climb_week', 'forbidden', 'insufficient_treasury', 'lap_day', 'need_spirits', 'no_cabinet', 'no_owner', 'not_found', 'not_yours',
  'ride_week', 'session_not_found', 'taiko_week', 'too_soon', 'unknown_item', 'unknown_style', 'unlit', 'closed',
]);

describe('why something could not be done', () => {
  it('is told in Italian on an Italian page, whatever the server refuses', () => {
    const dir = new URL('../../api/src/', import.meta.url);
    const code = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
    const codes = new Set([...code.matchAll(/(?:fail|new GameError)\(\s*\d+\s*,\s*'([a-z_0-9]+)'/g)].map((m) => m[1]!));
    expect(codes.size).toBeGreaterThan(250);
    // Each place has words of its own (duels, games, courses...); the rest is in `tradeErrors`.
    const own = Object.values(italian).flatMap((part) => (part && typeof part === 'object' && 'errors' in part ? Object.keys(part.errors as object) : []));
    const known = new Set([...own, ...Object.keys(italian.tradeErrors)]);
    expect([...codes].filter((c) => !known.has(c) && !NEVER_SHOWN.has(c) && !c.startsWith('bad_')).sort()).toEqual([]);
  });

  it('first the words of the place, then the common ones, then those of the server', () => {
    const e = new ApiError(402, 'insufficient_ki', 'It costs 5 Ki.');
    expect(whyNot(e, italian)).toBe('Ki insufficienti.');
    expect(whyNot(e, italian, { insufficient_ki: 'Qui no.' })).toBe('Qui no.');
    expect(whyNot(new ApiError(409, 'new_thing', 'Said by the server.'), en)).toBe('Said by the server.');
    expect(whyNot(new TypeError('Failed to fetch'), italian)).toBe(italian.common.failed);
  });
});
