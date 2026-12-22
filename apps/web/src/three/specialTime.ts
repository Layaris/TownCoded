import type { MutableRefObject } from 'react';
import { clock } from './fights';
import type { Vec } from './fightShapes';

/** Seconds of a special: energy gathers, flies, and lands with the server's blow. */
export const GO = 0.4, HIT = 0.7;
/** From afar the flight is longer: everything is drawn as if it always landed at `HIT`. `lands`: seconds of this one. */
export const moment = (born: number, lands: number) => {
  const t = clock.t - born;
  return t < GO ? t : t < lands ? GO + ((t - GO) / (lands - GO)) * (HIT - GO) : HIT + t - lands;
};
/** Where the other one was when the blow landed. */
export type Hit = MutableRefObject<Vec | null>;
