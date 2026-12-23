import { useEffect, useRef } from 'react';
import type { SeasonTheme } from '@towncoded/shared';
import { ready, sfxOn, strike } from './audio/mixer';
import type { Clip } from './audio/packs';
import { hourOf } from './score';

/**
 * The island when nobody does anything: birds by day, crickets by night, one at a time and each from its own side. It is
 * one of the effects (same switch), softer than a step, and comes home some seconds after everything else.
 */
export interface Outdoors {
  season: SeasonTheme;
  /** Hour of the sky of who listens, 0 to 24. */
  hour: number;
  weather?: string;
}
export interface Singer {
  clip: Clip;
  /** How many times it says it, and the seconds between one and the next. */
  times: number;
  every: number;
  /** Seconds of quiet before the next singer. */
  rest: number;
}
/** Who sings now. Nobody in the rain, the snow and the storm: there they are all under cover. */
export function singer({ season, hour, weather = 'clear' }: Outdoors, random = Math.random): Singer | null {
  if (weather === 'rain' || weather === 'snow' || weather === 'storm') return null;
  const time = hourOf(hour), cold = season === 'yuki' ? 1.8 : 1;
  const between = (a: number, b: number) => a + (b - a) * random();
  if (time === 'night' || (time === 'dusk' && random() < 0.6)) {
    // The bell cricket sings from the summer to the first cold.
    const bell = (season === 'matsuri' || season === 'momiji') && random() < 0.4;
    return bell
      ? { clip: 'nature/bell', times: 2 + Math.floor(random() * 2), every: 2.1, rest: between(4, 9) }
      : { clip: 'nature/cricket', times: 3 + Math.floor(random() * 4), every: 1.7, rest: between(3, 8) * cold };
  }
  const busy = time === 'dawn' ? 0.55 : 1;
  return random() < 0.6 ? { clip: 'nature/song', times: 1, every: 0, rest: between(8, 20) * busy * cold } : { clip: 'nature/call', times: 1 + Math.floor(random() * 2), every: 2.6, rest: between(6, 15) * busy * cold };
}

/** Lets them sing while `on`. The island is drawn and played with first: the sounds are asked for only after a while. */
export function useNature(on: boolean, outdoors: Outdoors): void {
  const now = useRef(outdoors);
  now.current = outdoors;
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout>;
    const later = (seconds: number, then: () => void) => void (timer = setTimeout(then, seconds * 1000));
    // Browsers allow sounds after a touch of the page: before, not even a download.
    const quiet = () => document.hidden || !sfxOn() || navigator.userActivation?.hasBeenActive === false;
    const next = () => {
      const who = quiet() ? null : singer(now.current);
      if (!who) return later(6, next);
      const near = 0.4 + Math.random() * 0.4, pan = Math.random() * 1.6 - 0.8, rate = 0.94 + Math.random() * 0.12;
      let said = 0;
      const say = () => {
        if (quiet()) return later(6, next);
        strike(who.clip, near, { pan, rate, vary: 0.01, echo: 0.2 });
        if (++said < who.times) later(who.every * (0.9 + Math.random() * 0.3), say);
        else later(who.rest, next);
      };
      void ready('nature').then(() => alive && say());
    };
    let alive = true;
    later(5, next);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [on]);
}
