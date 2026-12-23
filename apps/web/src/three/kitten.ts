import { useSyncExternalStore } from 'react';
import { KITTEN_CALL, KITTEN_HIDE, type KittenNews } from '@towncoded/shared';
import { petVoice } from '../petVoice';
import { sayWord } from './fights';
import { ears, walkers } from './walkers';

/** The kitten of the home this page is in, as the server told it. Null: none to speak of. */
export interface Kitten {
  news: KittenNews;
  /** Seconds of performance.now(). */
  since: number;
}
/** How loud it answers from each distance. */
const LOUD = { hot: 1, warm: 0.7, cold: 0.42 } as const;
/** Seconds between a call and its answer: long enough to be an answer. */
const THINKS = 0.45;

let kitten: Kitten | null = null;
const watchers = new Set<() => void>();
const tell = (next: Kitten | null) => {
  kitten = next;
  watchers.forEach((f) => f());
};
export const kittenNow = () => kitten;
export const useKitten = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), kittenNow);

export function hearKitten(news: KittenNews, me: string) {
  const say = () => {
    tell({ news, since: performance.now() / 1000 });
    if (news.how === 'found') petVoice('neko', 1, true);
    else if ('yaw' in news && walkers.has(me)) petVoice('neko', LOUD[news.how], true, (Math.sin(news.yaw) * ears.x + Math.cos(news.yaw) * ears.z) * 0.85);
  };
  if ('yaw' in news) setTimeout(say, THINKS * 1000);
  else say();
}
export const callKitten = () => sayWord(KITTEN_CALL);
export const hideKitten = () => sayWord(KITTEN_HIDE);
/** Out of the home. */
export const forgetKitten = () => tell(null);
