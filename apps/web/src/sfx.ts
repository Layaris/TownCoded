import { useEffect, useState } from 'react';
import { type FightStyle } from '@towncoded/shared';
import { setSfx, sfxOn, strike, takesOf, warm, type How } from './audio/mixer';
import { type Clip } from './audio/packs';

/**
 * What each thing of the game says. The recordings are built by scripts/sounds and played by audio/mixer.ts; here is only
 * which one, how loud and how far. On by default; browsers let them play after the visitor has touched the page.
 */
export { sfxOn } from './audio/mixer';
export type Sfx = 'cast' | 'bite' | 'catch' | 'rare' | 'escape' | 'plant' | 'harvest' | 'levelup' | 'mission' | 'firework' | 'lantern';

/** [on, toggle], kept in sync across every button that shows it. */
export function useSfx(): [boolean, () => void] {
  const [on, setOn] = useState(sfxOn);
  useEffect(() => {
    const sync = () => setOn(sfxOn());
    window.addEventListener('tc:sfx', sync);
    return () => window.removeEventListener('tc:sfx', sync);
  }, []);
  return [
    on,
    () => {
      setSfx(!on);
      if (!on) void warm('core').then(() => play('mission'));
    },
  ];
}

const PRIZES: Record<Sfx, readonly [Clip, How?]> = {
  cast: ['shore/cast'],
  bite: ['shore/bite'],
  catch: ['shore/catch.1'],
  rare: ['core/rare', { vary: 0 }],
  escape: ['core/escape', { vary: 0 }],
  plant: ['core/plant'],
  harvest: ['core/harvest', { vary: 0.02 }],
  levelup: ['core/levelup', { vary: 0 }],
  mission: ['core/mission', { vary: 0 }],
  firework: ['core/firework', { echo: 0.3, vary: 0.08 }],
  lantern: ['core/lantern', { vary: 0 }],
};
export function play(name: Sfx, how?: How): void {
  strike(PRIZES[name][0], 1, { ...PRIZES[name][1], ...how });
}
/** Gates and rings one after the other go up a scale: the ear knows how far the run is. `n` from 0. */
const LADDER = [0.75, 0.842, 0.945, 1.122, 1.26, 1.5] as const;
export const ladder = (n: number): number => LADDER[Math.max(0, Math.min(LADDER.length - 1, n))]!;

/**
 * Feet of a walking spirit: grass, snow, or the wood of a sandal on stone. `near` (0 to 1) makes the spirits far away quieter,
 * `pan` puts them on their side.
 */
export function footfall(kind: 'step' | 'jump' | 'land' | 'slide' | 'flap', stone: boolean, near = 1, pan = 0, snow = false): void {
  // Until its sounds have arrived, the snow is walked on like grass.
  if (snow && !stone && kind === 'step') {
    if (takesOf('nature/step.snow').length) return void strike('nature/step.snow', near, { vary: 0.07, gain: 0.85 + Math.random() * 0.3, pan, echo: 0.03 });
    void warm('nature');
  }
  const clip: Clip = kind === 'jump' || kind === 'flap' ? `core/${kind}` : `core/${kind}.${stone ? 'stone' : 'grass'}`;
  strike(clip, near, kind === 'step' ? { vary: 0.07, gain: 0.85 + Math.random() * 0.3, pan, echo: 0.05 } : { vary: 0.06, pan });
}

export type FightNote = 'swing' | 'kick' | 'hit' | 'smash' | 'block' | 'parry' | 'break' | 'charge' | 'strike' | 'fall' | 'ko' | 'gong';
/** What a weapon says in its own way; for the rest it sounds like a bare hand. */
const OWN: ReadonlySet<string> = new Set(['swing', 'kick', 'hit', 'smash', 'strike']);
export function fightSound(kind: FightNote, near = 1, arm: FightStyle = 'fists', pan = 0): void {
  const clip = (arm !== 'fists' && OWN.has(kind) ? `fight/${arm}.${kind}` : `fight/${kind}`) as Clip;
  const still = kind === 'gong' || kind === 'ko' || kind === 'parry' || kind === 'fall';
  strike(clip, near, { vary: still ? 0 : 0.06, pan, echo: kind === 'swing' ? 0.05 : 0.12 });
}

export type SpecialVoice = 'ofuda' | 'petals' | 'fireflies' | 'foxfire' | 'sun' | 'thunder' | 'rift' | 'dragon' | 'will' | 'abyss';
/** The special move, a voice for every aura: it gathers, then it lands `lands` seconds later. */
export function specialSound(s: { kind: string; voice?: SpecialVoice }, near = 1, pan = 0, lands = 0.7): void {
  const voice = s.voice ?? (s.kind as SpecialVoice);
  strike(`special/${voice}.rise`, near, { vary: 0, pan });
  strike(`special/${voice}.land`, near, { vary: 0, after: lands, pan: pan / 2, echo: 0.16 });
}

/** The sounds of the games on foot. */
export function isleSound(kind: 'toss' | 'splat' | 'tag' | 'found' | 'wrong' | 'veil' | 'spook' | 'hint' | 'move' | 'fuse' | 'lit' | 'boom', near = 1, pan = 0): void {
  strike(`isle/${kind}`, near, { vary: kind === 'toss' || kind === 'splat' || kind === 'fuse' ? 0.07 : 0.01, pan, echo: kind === 'boom' ? 0.25 : 0.1 });
}

/** Over the island: mushrooms, winds, steps that give way, lanterns that light up and the bell on top. */
export function skySound(kind: 'boing' | 'wind' | 'crack' | 'lantern' | 'fall' | 'bell' | 'roof' | 'start' | 'ring' | 'goal' | 'put' | 'take', near = 1, pan = 0, rate = 1): void {
  strike(`sky/${kind}`, near, { rate, vary: kind === 'boing' || kind === 'crack' || kind === 'roof' ? 0.06 : 0, pan });
}

/** A falling scale, for the coins that follow each other in the arcade. */
const CHAIN = [1, 1.122, 1.26, 1.498, 1.682] as const;
/** Company on foot: the decorations played, a high five, a friend who arrives. */
export function togetherSound(kind: 'taiko' | 'chime' | 'feed' | 'splash' | 'coin' | 'miss' | 'clap' | 'friend' | 'throw' | 'sit', near = 1, n = 0, pan = 0): void {
  // One hand of the drum is higher than the other.
  if (kind === 'taiko') return void strike(n % 2 ? 'together/taiko.high' : 'together/taiko.low', near, { pan: pan + (n % 2 ? 0.12 : -0.12), vary: 0.02 });
  strike(`together/${kind}`, near, { pan, rate: kind === 'coin' ? CHAIN[n % CHAIN.length]! : 1, vary: kind === 'splash' || kind === 'feed' || kind === 'clap' ? 0.07 : 0.01 });
}

/** Live fishing and digging. `n`: how rare the catch is, or which tug this is. */
export function shoreSound(kind: 'cast' | 'plop' | 'bite' | 'tug' | 'ok' | 'slip' | 'catch' | 'lost' | 'dig' | 'chest', near = 1, n = 0, pan = 0): void {
  if (kind === 'catch') return void strike(`shore/catch.${Math.max(0, Math.min(3, n)) as 0 | 1 | 2 | 3}`, near, { vary: 0, pan });
  strike(`shore/${kind}`, near, { rate: kind === 'tug' ? 1 + Math.min(n, 8) * 0.035 : 1, vary: 0.04, pan });
}

/** A small toggle button for the effects (not the music). */
export function sfxLabel(on: boolean): string {
  return on ? '🔔' : '🔕';
}
