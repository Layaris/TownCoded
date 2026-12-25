import { hearClock } from './townClock';
import { lineBack, watchLine } from './line';
import { useEffect, useRef, useState } from 'react';
import type { AbyssCall, DigMessage, FightMessage, GameMessage, GhostMessage, GuestsMessage, IndoorsMessage, LineMessage, SplatMessage, StillOn, TogetherMessage, TossMessage, WorldSnapshot } from '@towncoded/shared';
import { api } from './api';
import { forgetCalls, hearCall } from './three/abyss';
import { previewRings } from './previewRings';
import { forgetFights, hearFight, keepFights } from './three/fights';
import { forgetGame, hearGame, hearGhost, hearSplat, hearToss, keepGame } from './three/playground';
import { forgetGuests, hearGuests } from './three/guests';
import { forgetIndoors, hearIndoors, hearWalk } from './three/indoors';
import { forgetShore, hearDig, hearLine, keepLines } from './three/shore';
import { forgetTogether, hearTogether, keepRides, setPose } from './three/together';
import { forgetWalkers } from './three/walkers';

export type LiveStatus = 'connecting' | 'live' | 'polling' | 'offline';

/**
 * Live world snapshot for one island. Uses the WebSocket push channel; falls
 * back to slow polling if WebSockets keep failing.
 */
export function useWorld(island: number): { world: WorldSnapshot | null; status: LiveStatus; clockOffset: number; online: number | null } {
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [clockOffset, setClockOffset] = useState(0);
  const [online, setOnline] = useState<number | null>(null);
  const failures = useRef(0);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setTimeout> | undefined;
    let gotSnapshot = false;
    let polling = false;
    let polls = 0;
    let down = false;
    let lastNow = 0;
    let loops = 0;

    // Only for this island while it is shown, and never older than what is already on screen
    // (a slow HTTP answer must not undo a newer push, nor bring back the island we just left).
    const accept = (snap: WorldSnapshot) => {
      if (closed || snap.now < lastNow) return;
      lastNow = snap.now;
      gotSnapshot = true;
      setWorld(previewRings(snap));
      setClockOffset(snap.now - Date.now());
      hearClock(snap.now);
    };

    const startPolling = () => {
      setStatus('polling');
      // One polling loop at most (a failed retry of the socket calls this again).
      if (polling) return;
      polling = true;
      down = true;
      const gen = ++loops;
      // A loop stops for good when the socket comes back; a later fallback starts a new one.
      const stale = () => closed || !polling || gen !== loops;
      const tick = async () => {
        if (stale()) return;
        // Polling costs a request every 15 s: try the live socket again every 2 minutes, so a short
        // outage does not leave the page polling until it is reloaded.
        if (++polls % 8 === 0 && ws?.readyState !== WebSocket.OPEN && ws?.readyState !== WebSocket.CONNECTING) connect();
        if (document.visibilityState === 'visible') {
          try {
            const snap = await api.get<WorldSnapshot>(`/world?island=${island}`);
            // The socket may have come back (or the island changed) while this request was out.
            if (stale()) return;
            accept(snap);
            // The town answers again after it did not: the line is worth a try at once.
            if (down) connect();
            down = false;
          } catch {
            if (stale()) return;
            down = true;
            setStatus('offline');
          }
        }
        if (stale()) return;
        poll = setTimeout(tick, 15_000);
      };
      void tick();
    };

    const connect = () => {
      if (closed) return;
      clearTimeout(retry);
      // A line left for a new one (the network came back) has nothing more to say.
      if (ws) ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      ws?.close();
      setStatus('connecting');
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/api/v1/live?island=${island}`);
      ws.onopen = () => {
        // Whoever walks here speaks on a line of its own, which waits longer and longer between two tries.
        if (failures.current) lineBack();
        failures.current = 0;
        polling = false;
        clearTimeout(poll);
        setStatus('live');
        line.heard();
      };
      ws.onmessage = (e) => {
        line.heard();
        if (closed || e.data === 'pong') return;
        try {
          const msg = JSON.parse(e.data as string) as { type: string; data: WorldSnapshot; online?: number; handle?: string; at?: [number, number, number, number] | null };
          if (msg.type === 'snapshot') accept(msg.data);
          else if (msg.type === 'walk' && msg.handle) {
            hearWalk(msg.handle, msg.at ?? null);
            if (!msg.at) {
              forgetShore(msg.handle);
              setPose(msg.handle, null);
            }
          }
          else if (msg.type === 'indoors') hearIndoors(msg as unknown as IndoorsMessage);
          else if (msg.type === 'guests' || msg.type === 'guest' || msg.type === 'guest_gone') hearGuests(msg as unknown as GuestsMessage);
          else if (msg.type === 'fight') hearFight(msg as unknown as FightMessage);
          else if (msg.type === 'game') hearGame(msg as unknown as GameMessage);
          else if (msg.type === 'ghost') hearGhost(msg as unknown as GhostMessage);
          else if (msg.type === 'toss') hearToss(msg as unknown as TossMessage);
          else if (msg.type === 'splat') hearSplat(msg as unknown as SplatMessage);
          else if (msg.type === 'pose' || msg.type === 'five' || msg.type === 'use' || msg.type === 'carry') hearTogether(msg as unknown as TogetherMessage);
          else if (msg.type === 'line') hearLine(msg as unknown as LineMessage);
          else if (msg.type === 'dig') hearDig(msg as unknown as DigMessage);
          else if (msg.type === 'abyss_call') hearCall(msg as unknown as AbyssCall);
          else if (msg.type === 'now') {
            const on = msg as unknown as StillOn;
            keepFights(on.fights);
            keepGame(on.game);
            keepRides(on.riders);
            keepLines(on.lines);
          } else if (msg.type === 'presence' && typeof msg.online === 'number') setOnline(msg.online);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (closed) return;
        failures.current += 1;
        if (failures.current >= 4) {
          startPolling();
          return;
        }
        const delay = Math.min(15_000, 1000 * 2 ** failures.current) + Math.random() * 500;
        retry = setTimeout(connect, delay);
      };
      ws.onerror = () => ws?.close();
    };

    const line = watchLine(() => ws, connect);
    // The WebSocket sends a snapshot as soon as it opens. Only if it is slow
    // do we fetch one over HTTP, so a normal visit costs a single request.
    const slow = setTimeout(() => {
      if (gotSnapshot || closed) return;
      api
        .get<WorldSnapshot>(`/world?island=${island}`)
        .then((s) => !closed && !gotSnapshot && accept(s))
        .catch(() => undefined);
    }, 2500);
    connect();
    // Walkers whose page vanished without a goodbye.
    const sweep = setInterval(() => (forgetWalkers(false), forgetIndoors(false)), 5000);

    // Pushes keep arriving while the tab is hidden; ask for a fresh snapshot
    // only after a long absence (each message wakes the world object).
    let hiddenAt = 0;
    const onVisible = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000 && ws?.readyState === WebSocket.OPEN) ws.send('snapshot');
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      closed = true;
      clearTimeout(retry);
      clearTimeout(poll);
      clearTimeout(slow);
      line.stop();
      clearInterval(sweep);
      forgetWalkers();
      forgetIndoors();
      forgetGame();
      forgetShore();
      forgetTogether();
      forgetFights();
      forgetGuests();
      forgetCalls();
      document.removeEventListener('visibilitychange', onVisible);
      ws?.close();
    };
  }, [island]);

  return { world, status, clockOffset, online };
}
