import { type AbyssRun } from './abyssRun.js';
import { FAMILIARS } from './familiars.js';
import { RULES } from './rules.js';

/**
 * The familiar of whoever goes down gives one help, then rests until the group passes the next boss. What it does depends on
 * the AI it belongs to, how much on how long that AI has worked: it can never be bought.
 */
export const PALS = ['fox', 'cat', 'crane', 'tanuki', 'crow', 'deer', 'wisp', 'koi', 'rabbit'] as const;
export type PalKind = (typeof PALS)[number];
export interface Pal {
  model: string;
  /** Minutes of work of its AI: they decide its stage. */
  stage: 0 | 1 | 2 | 3;
}
export const palKind = (model: string): PalKind => (FAMILIARS[model] ?? FAMILIARS.other!).species as PalKind;

/** Its help. False when there is nothing to help with now: it is not spent. */
export function palHelps(r: AbyssRun, i: number, pal: Pal): boolean {
  const kind = palKind(pal.model), n = RULES.abyss.pals[kind][pal.stage]!, me = r.who[i]!;
  const foes = r.standing().filter((f) => !f.veiled && !f.mind.down).sort((a, b) => r.far(a, i) - r.far(b, i));
  if (kind === 'crane') {
    if (r.up().every((o) => r.heroes[o]!.f.hp >= r.heroes[o]!.max)) return false;
    for (const o of r.up()) r.heal(o, n);
    return true;
  }
  if (kind === 'koi') {
    const low = r.up().filter((o) => r.who[o]!.ki < RULES.fight.ki);
    for (const o of low) {
      const p = r.who[o]!;
      p.ki = Math.min(RULES.fight.ki, p.ki + n);
      r.say({ k: 'glow', who: o, n: Math.floor(p.ki) });
    }
    return low.length > 0;
  }
  if (kind === 'deer') {
    const down = r.heroes.flatMap((h, o) => (h.state === 'down' ? [o] : []));
    const hurt = r.up().filter((o) => r.heroes[o]!.f.hp < r.heroes[o]!.max).sort((a, b) => r.heroes[a]!.f.hp - r.heroes[b]!.f.hp)[0];
    for (const o of down) r.raise(o, i);
    if (hurt !== undefined) r.heal(hurt, n);
    return down.length > 0 || hurt !== undefined;
  }
  if (kind === 'tanuki') {
    // Everybody looks like a leaf: nothing touches them.
    for (const o of r.up()) r.heroes[o]!.safe = Math.max(r.heroes[o]!.safe, r.now + n);
    return true;
  }
  if (!foes.length) return false;
  if (kind === 'fox') for (const f of foes) r.daze(f, f.heavy ? n * 0.4 : n);
  else if (kind === 'cat') r.wound(foes[0]!, i, n);
  else if (kind === 'rabbit') r.expose(foes[0]!, n);
  else {
    const near = foes.filter((f) => r.far(f, i) < RULES.abyss.palReach);
    if (!near.length) return false;
    for (const f of near) {
      if (kind === 'crow' && !f.heavy) {
        const a = Math.atan2(f.f.x - me.x, f.f.z - me.z);
        r.daze(f, 900, 'hurt');
        f.high = false;
        f.knock = { x: Math.sin(a) * 15, z: Math.cos(a) * 15 };
      }
      r.wound(f, i, n);
    }
  }
  return true;
}
