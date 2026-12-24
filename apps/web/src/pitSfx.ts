import { useEffect } from 'react';
import { NEXT_DUNGEONS, RULES, type AbyssBoss, type FoeKind, type NextFoe, type NextLord, type PalKind } from '@towncoded/shared';
import { ready, sfxOn, strike, takesOf, type Playing } from './audio/mixer';
import type { Clip } from './audio/packs';
import { setPace } from './sound';
import { onPit, type Descent } from './three/abyss';
import { aside, hearing } from './three/walkers';

/** The voices of the pagoda. Its pack comes home at the gate, never before. */
export type PitNote =
  | AbyssBoss | 'oni' | 'open' | 'floor' | 'clear' | 'warn' | 'burst' | 'slam' | 'water' | 'beam' | 'thunder' | 'fall' | 'crack' | 'foe' | 'gone'
  | 'exposed' | 'down' | 'lift' | 'pick' | 'unison' | 'won' | 'lost';
const VARIED = new Set<PitNote>(['warn', 'burst', 'slam', 'water', 'thunder', 'crack', 'foe', 'gone']);
export function abyssSound(kind: PitNote, near = 1, pan = 0, gain = 1): void {
  strike(`abyss/${kind}`, near, { vary: VARIED.has(kind) ? 0.06 : 0, pan, gain, echo: 0.28 });
}
const at = (kind: PitNote, x: number, z: number, gain = 1) => abyssSound(kind, hearing(x, z), aside(x, z), gain);
/** A familiar that helps: the pets of its kind lend it their voice. */
const VOICES: Record<PalKind, Clip> = {
  fox: 'pets/kitsune', cat: 'pets/neko', crane: 'pets/ltd_lucky_crane', tanuki: 'pets/tanuki', crow: 'pets/ltd_uguisu', deer: 'pets/ltd_silver_tanuki', wisp: 'pets/ltd_snow_fox', koi: 'pets/baby_dragon', rabbit: 'pets/moon_rabbit',
};
export function palSound(kind: PalKind): void {
  abyssSound('unison', 0.6);
  void ready('pets').then(() => strike(VOICES[kind], 1, { gain: 1.4, echo: 0.3 }));
}
/** The monsters of the dungeons to come have voices in a pack of their own: it comes home the first time one of them is met. */
const NEXT: ReadonlySet<string> = new Set<FoeKind>(Object.values(NEXT_DUNGEONS).flat());
const isNext = (k: string): k is NextFoe | NextLord => NEXT.has(k), isNextLord = (k: string): k is NextLord => k in RULES.abyss.next.lords;
const dread = (clip: Extract<Clip, `dread/${string}`>, x: number, z: number, near = hearing(x, z)) => strike(clip, near, { vary: 0.05, pan: aside(x, z), echo: 0.28 });
const BOSSES: ReadonlySet<string> = new Set<AbyssBoss>(['kappa', 'nurikabe', 'bakeneko', 'jorogumo', 'tengu', 'umibozu']);

/** What is heard of everything that is not a blow. */
function commotion() {
  let warned = 0, cracked = 0;
  return onPit((e, p) => {
    const now = performance.now();
    if (e.k === 'danger') {
      // Many things warn together: one voice is enough.
      if (now - warned < 140) return;
      warned = now;
      at('warn', e.shape.x, e.shape.z);
      if (e.look === 'curse' && e.shape.s === 'line') at('beam', e.shape.x, e.shape.z);
    } else if (e.k === 'foe') {
      if (BOSSES.has(e.kind)) {
        if (e.like === undefined) abyssSound(e.kind as AbyssBoss, 0.95);
      } else if (isNext(e.kind)) dread(`dread/${e.kind}`, e.x, e.z, isNextLord(e.kind) ? 0.95 : undefined);
      else if (e.kind === 'red' || e.kind === 'blue') at('oni', e.x, e.z);
      else at('foe', e.x, e.z);
    } else if (e.k === 'dead') {
      const f = p.fallen.find((o) => o.slot === e.slot);
      if (!f) return;
      if (e.how === 'burst') at('burst', f.at.x, f.at.z);
      else if (e.how === 'fall') at('fall', f.at.x, f.at.z);
      else if (isNextLord(f.kind)) dread(`dread/${f.kind}.last`, f.at.x, f.at.z, 0.95);
      else at('gone', f.at.x, f.at.z, BOSSES.has(f.kind) ? 1.8 : 1);
    } else if (e.k === 'crack') {
      if (now - cracked < 120) return;
      cracked = now;
      abyssSound('crack', 0.9);
    } else if (e.k === 'floor') {
      if (e.gone) abyssSound('fall', 0.55);
    } else if (e.k === 'phase') {
      abyssSound('open', 0.6);
      for (const f of p.foes.values()) {
        if (BOSSES.has(f.kind)) return abyssSound(f.kind as AbyssBoss, 0.95);
        if (isNextLord(f.kind)) return void dread(`dread/${f.kind}`, f.at.x, f.at.z, 0.95);
      }
    } else if (e.k === 'word') {
      if (e.what === 'exposed') abyssSound('exposed', 0.9);
      else if (e.what === 'rage' || e.what === 'rise') abyssSound('oni', 0.9);
    } else if (e.k === 'fire') abyssSound('lift', 0.7);
    else if (e.k === 'unison') at('unison', e.x, e.z);
    else if (e.k === 'down' || e.k === 'out') abyssSound('down', e.who === p.me ? 1 : 0.6);
    else if (e.k === 'lift' || e.k === 'charm') abyssSound('lift', e.k === 'charm' || e.who === p.me ? 1 : 0.6);
  });
}

/** The breath of the pagoda: heard as long as the descent lasts. */
function useBreath(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let bed: Playing | null = null, left = false;
    const start = () => {
      const [take] = takesOf('abyss/bed.loop');
      if (left || bed || !take || !sfxOn()) return;
      bed = strike('abyss/bed.loop', 1, { gain: 1.5, vary: 0, echo: 0, loop: [0.15, take.duration - 0.25] });
    };
    const swap = () => {
      if (!sfxOn()) {
        bed?.stop(0.4);
        bed = null;
      } else void ready('abyss').then(start);
    };
    swap();
    window.addEventListener('tc:sfx', swap);
    return () => {
      left = true;
      window.removeEventListener('tc:sfx', swap);
      bed?.stop(1.2);
    };
  }, [on]);
}

/** Everything heard below. Called once, by the screen of the descent. */
export function usePitSounds(p: Descent | null) {
  const id = p?.v.id, floor = p?.v.floor, phase = p?.v.phase, won = p?.v.end?.won;
  useEffect(() => commotion(), []);
  useBreath(id != null);
  useEffect(() => {
    if (phase === 'ready') abyssSound(floor === 1 ? 'open' : 'floor');
    else if (phase === 'pick') abyssSound('clear');
    else if (phase === 'over') abyssSound(won ? 'won' : 'lost');
  }, [id, floor, phase, won]);
  // The drums of the music, for who keeps it on, follow the fight.
  useEffect(() => {
    if (phase !== 'play') return;
    const beat = () => setPace('run');
    beat();
    const t = setInterval(beat, 1000);
    return () => clearInterval(t);
  }, [phase]);
}
