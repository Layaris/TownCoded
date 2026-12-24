import { useEffect, useReducer, useRef } from 'react';
import { RULES, type ArenaAsk, type ArenaBody, type ArenaMessage, type ArenaNo, type ArenaPlayer, type FightClassNews, type FightMessage, type GuestMade, type StrollStep } from '@towncoded/shared';
import { stepOf } from '../components/WalkHud';
import { watchLine } from '../line';
import { play } from '../sfx';
import { forgetFights, hearFight, keepFights, myFight, steerFighter } from './fights';
import { forgetWalkers, hearWalker, walkers } from './walkers';

/** The one line of the page of the guests: who is here, challenges, and the duel itself. The island and its sockets have no part in it. */

export type Hello = { guest: GuestMade } | { member: 1 };
export interface ArenaState {
  line: 'opening' | 'open' | 'lost' | 'shut' | 'elsewhere';
  me: ArenaBody | null;
  rival: ArenaBody | null;
  room: string;
  here: ArenaPlayer[];
  isle: ArenaPlayer[];
  /** Somebody challenged us. */
  call: (ArenaAsk & { until: number }) | null;
  /** We challenged somebody. */
  sent: (ArenaAsk & { coming?: boolean }) | null;
  no: ArenaNo | null;
  /** How our last challenge went, when it was not a yes. */
  said: { name: string; how: 'no' | 'gone' } | null;
}
const EMPTY: ArenaState = { line: 'opening', me: null, rival: null, room: '', here: [], isle: [], call: null, sent: null, no: null, said: null };

/** In a duel the server must hear often that this spirit is still there. */
const STAND_MS = 1800;
/** Lists asked again now and then: whoever opens the island in the meantime appears. */
const LOOK_MS = 30_000;

export function useArena(hello: Hello | null, first: { room: string | null; ask: string | null }) {
  const [state, set] = useReducer((s: ArenaState, more: Partial<ArenaState>) => ({ ...s, ...more }), EMPTY);
  const now = useRef(state);
  now.current = state;
  const wire = useRef<WebSocket | null>(null);
  const say = (m: object) => wire.current?.readyState === WebSocket.OPEN && wire.current.send(JSON.stringify(m));
  useEffect(() => {
    if (!hello) return;
    set(EMPTY);
    let closed = false, fails = 0, key = '', room = '', handle = '', last = '', sent = 0;
    let come: typeof first | null = first;
    let retry: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setTimeout>;
    const connect = () => {
      clearTimeout(retry);
      // A line left for a new one (the network came back): its goodbye must not be taken for the end of the new one.
      if (wire.current) wire.current.onopen = wire.current.onmessage = wire.current.onclose = null;
      wire.current?.close();
      const ws = (wire.current = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/duel/live`));
      ws.onopen = () => ws.send(JSON.stringify({ ...hello, ...(key ? { key, mine: room } : {}), ...(come?.room ? { room: come.room } : {}), ...(come?.ask ? { ask: come.ask } : {}) }));
      ws.onmessage = (e) => {
        live.heard();
        if (closed || e.data === 'pong') return;
        let m: ArenaMessage | FightMessage | FightClassNews | { type: 'walk'; handle: string; at: StrollStep | null };
        try {
          m = JSON.parse(e.data as string) as typeof m;
        } catch {
          return;
        }
        if (m.type === 'fight') {
          hearFight(m);
          if (m.f.phase !== 'over' && (now.current.call || now.current.sent || now.current.said)) set({ call: null, sent: null, said: null });
        } else if (m.type === 'walk') hearWalker(m.handle, m.at);
        else if (m.type === 'fight_class') window.dispatchEvent(new CustomEvent('tc-fight', { detail: m }));
        else if (m.type === 'arena_in') {
          fails = 0;
          come = null;
          ({ key, room } = m);
          handle = m.me.handle;
          last = '';
          steerFighter(handle, (text) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            // Which way it slides, before the slide itself.
            const w = text === '{"f":"dodge"}' ? walkers.get(handle) : null;
            if (w) ws.send((last = stepOf(w)));
            ws.send(text);
          });
          // A challenge does not outlive the line it was made on.
          set({ line: 'open', me: m.me, room, no: null, call: null, sent: null });
        } else if (m.type === 'arena_here') {
          // Told only to who is not in a duel: one still shown here ended while the line was down.
          keepFights([]);
          set({ here: m.here, isle: m.isle });
        } else if (m.type === 'arena_rival') set({ rival: m.rival });
        else if (m.type === 'arena_ask') {
          if (m.mine) set({ sent: m.ask, no: null, said: null });
          else {
            set({ call: { ...m.ask, until: performance.now() + m.ask.left } });
            play('mission');
          }
        } else if (m.type === 'arena_answer') {
          const { call, sent: mine } = now.current;
          if (m.how === 'coming') set({ sent: mine && { ...mine, coming: true } });
          else set({ call: call?.id === m.id ? null : call, ...(mine?.id === m.id ? { sent: null, said: m.how === 'yes' ? null : { name: m.name, how: m.how } } : {}) });
        } else if (m.type === 'arena_no') set({ no: m.why });
      };
      ws.onclose = (e) => {
        const dueling = !!myFight();
        if (closed) return;
        if (handle) steerFighter(handle, null);
        if (e.code === 4000) return set({ line: 'elsewhere' });
        // Never let in: full, or the day is over. After a duel that was going on it is worth trying longer.
        if (++fails > (key ? 6 : 2)) return set({ line: 'shut', call: null, sent: null });
        set({ line: key ? 'lost' : 'opening' });
        retry = setTimeout(connect, dueling ? 300 * fails : 1000 * 2 ** (fails - 1));
      };
    };
    // Only a page that is waiting for the line or has one: whoever plays from another tab, or was not let in, is left alone.
    const live = watchLine(() => wire.current, () => /^(open|opening|lost)$/.test(now.current.line) && connect());
    connect();
    const step = () => {
      beat = setTimeout(step, RULES.fight.sendMs);
      const w = walkers.get(handle), ws = wire.current;
      // Outside of a duel nobody needs to know where the feet are: nothing is sent.
      if (!w || !myFight() || ws?.readyState !== WebSocket.OPEN) return;
      const text = stepOf(w), at = Date.now();
      if (text === last && at - sent < STAND_MS) return;
      last = text;
      sent = at;
      ws.send(text);
    };
    step();
    const look = setInterval(() => key && !myFight() && document.visibilityState === 'visible' && wire.current?.readyState === WebSocket.OPEN && wire.current.send('{"here":1}'), LOOK_MS);
    const sweep = setInterval(() => forgetWalkers(false), 5000);
    return () => {
      closed = true;
      live.stop();
      clearTimeout(retry);
      clearTimeout(beat);
      for (const id of [look, sweep]) clearInterval(id);
      steerFighter(handle, null);
      wire.current?.close();
      forgetWalkers();
      forgetFights();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hello]);
  return {
    ...state,
    ask: (to: ArenaPlayer, isle: boolean) => {
      set({ no: null, said: null });
      say(isle ? { isle: to.handle } : { ask: to.handle });
    },
    again: (handle: string) => say({ ask: handle }),
    answer: (id: number, yes: boolean) => {
      say(yes ? { yes: id } : { no: id });
      set({ call: null });
    },
    cancel: () => {
      if (state.sent) say({ no: state.sent.id });
      set({ sent: null });
    },
  };
}
