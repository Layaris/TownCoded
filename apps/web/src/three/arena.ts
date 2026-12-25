import { useEffect, useReducer, useRef } from 'react';
import { RULES, type ArenaAsk, type ArenaBody, type ArenaMessage, type ArenaNo, type AloneNews, type ArenaPlayer, type FightClassNews, type GuestMade } from '@towncoded/shared';
import { ALONE_MS, FIGHT_STAND_MS, SEND_MS, STAND_MS, stepOf } from '../components/WalkHud';
import { watchLine } from '../line';
import { play } from '../sfx';
import { myFight, steerFighter } from './fights';
import { setOwnGuest } from './guests';
import { heldPose } from './together';
import { walkers } from './walkers';

/**
 * The line a guest speaks on: where they walk, challenges, what the hands do in a duel. What happens on the island, and the duel itself, is heard on
 * the live line of the island (`useWorld`), like everybody else there.
 */

export type Hello = { guest: GuestMade } | { member: 1 };
export interface ArenaState {
  line: 'opening' | 'open' | 'lost' | 'shut' | 'elsewhere';
  me: ArenaBody | null;
  /** Where they walk; 0 before the door opens. */
  island: number;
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
const EMPTY: ArenaState = { line: 'opening', me: null, island: 0, room: '', here: [], isle: [], call: null, sent: null, no: null, said: null };

/** Lists asked again now and then: whoever opens the island in the meantime appears. */
const LOOK_MS = 30_000;

export function useArena(hello: Hello | null, first: { room: string | null; ask: string | null; with: string | null }) {
  const [state, set] = useReducer((s: ArenaState, more: Partial<ArenaState>) => ({ ...s, ...more }), EMPTY);
  const now = useRef(state);
  now.current = state;
  const wire = useRef<WebSocket | null>(null);
  const say = (m: object) => wire.current?.readyState === WebSocket.OPEN && wire.current.send(JSON.stringify(m));
  useEffect(() => {
    if (!hello) return;
    set(EMPTY);
    let closed = false, fails = 0, key = '', room = '', handle = '', last = '', sent = 0, alone = false;
    /** Let in on this line: before that nothing else may be said. */
    let inside = false;
    let come: typeof first | null = first;
    let retry: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setTimeout>;
    const connect = () => {
      clearTimeout(retry);
      // A line left for a new one (the network came back): its goodbye must not be taken for the end of the new one.
      if (wire.current) wire.current.onopen = wire.current.onmessage = wire.current.onclose = null;
      wire.current?.close();
      inside = false;
      const ws = (wire.current = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/duel/live`));
      ws.onopen = () => ws.send(JSON.stringify({ ...hello, ...(key ? { key, mine: room } : {}), ...(come?.room ? { room: come.room } : {}), ...(come?.ask ? { ask: come.ask } : {}), ...(come?.with ? { with: come.with } : {}) }));
      ws.onmessage = (e) => {
        live.heard();
        if (closed || e.data === 'pong') return;
        let m: ArenaMessage | FightClassNews | AloneNews;
        try {
          m = JSON.parse(e.data as string) as typeof m;
        } catch {
          return;
        }
        if (m.type === 'alone') {
          // Whoever has just come sees this spirit at once.
          if (alone && !m.alone) last = '';
          alone = m.alone;
        } else if (m.type === 'fight_class') window.dispatchEvent(new CustomEvent('tc-fight', { detail: m }));
        else if (m.type === 'arena_in') {
          fails = 0;
          come = null;
          ({ key, room } = m);
          handle = m.me.handle;
          last = '';
          alone = false;
          inside = true;
          setOwnGuest(m.me);
          steerFighter(handle, (text) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            // Which way it slides, before the slide itself; and who seldom says where it is, before what it does there.
            const w = text === '{"f":"dodge"}' || (alone && !myFight()) ? walkers.get(handle) : null;
            if (w) ws.send((last = stepOf(w)));
            ws.send(text);
          });
          // A challenge does not outlive the line it was made on.
          set({ line: 'open', me: m.me, island: m.island, room, no: null, call: null, sent: null });
        } else if (m.type === 'arena_here') set({ here: m.here, isle: m.isle });
        else if (m.type === 'arena_isle') set({ island: m.island });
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
      const quick = !!myFight();
      beat = setTimeout(step, quick ? RULES.fight.sendMs : SEND_MS);
      const w = walkers.get(handle), ws = wire.current;
      if (!w || !inside || ws?.readyState !== WebSocket.OPEN) return;
      const at = Date.now();
      if (alone && last && !quick && at - sent < ALONE_MS) return;
      const text = stepOf(w);
      if (text === last && at - sent < (quick ? FIGHT_STAND_MS : STAND_MS)) return;
      // Still sitting or dancing: said again for whoever has just arrived.
      const pose = text === last ? heldPose(handle) : null;
      if (pose) ws.send(`{"p":"${pose}"}`);
      last = text;
      sent = at;
      ws.send(text);
    };
    step();
    const look = setInterval(() => key && !myFight() && document.visibilityState === 'visible' && wire.current?.readyState === WebSocket.OPEN && wire.current.send('{"here":1}'), LOOK_MS);
    return () => {
      closed = true;
      live.stop();
      clearTimeout(retry);
      clearTimeout(beat);
      clearInterval(look);
      steerFighter(handle, null);
      wire.current?.close();
      setOwnGuest(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hello]);
  return {
    ...state,
    ask: (to: ArenaPlayer, isle: boolean) => {
      set({ no: null, said: null });
      say(isle ? { isle: to.handle } : { ask: to.handle });
    },
    /** Somebody met on foot, or fought a moment ago. */
    again: (handle: string) => {
      set({ no: null, said: null });
      say(state.here.some((p) => p.handle === handle) ? { ask: handle } : { isle: handle });
    },
    /** A duel began: what was said before it is over. */
    clear: () => set({ call: null, sent: null, said: null, no: null }),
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
