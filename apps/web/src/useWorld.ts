import { useEffect, useRef, useState } from 'react';
import type { WorldSnapshot } from '@towncoded/shared';
import { api } from './api';

export type LiveStatus = 'connecting' | 'live' | 'polling' | 'offline';

/**
 * Live world snapshot for one island. Uses the WebSocket push channel; falls
 * back to slow polling if WebSockets keep failing.
 */
export function useWorld(island: number): { world: WorldSnapshot | null; status: LiveStatus; clockOffset: number } {
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [clockOffset, setClockOffset] = useState(0);
  const failures = useRef(0);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let poll: ReturnType<typeof setTimeout> | undefined;

    const accept = (snap: WorldSnapshot) => {
      setWorld(snap);
      setClockOffset(snap.now - Date.now());
    };

    const startPolling = () => {
      setStatus('polling');
      const tick = async () => {
        if (closed) return;
        if (document.visibilityState === 'visible') {
          try {
            accept(await api.get<WorldSnapshot>(`/world?island=${island}`));
          } catch {
            setStatus('offline');
          }
        }
        poll = setTimeout(tick, 15_000);
      };
      void tick();
    };

    const connect = () => {
      if (closed) return;
      setStatus('connecting');
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/api/v1/live?island=${island}`);
      ws.onopen = () => {
        failures.current = 0;
        setStatus('live');
        ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('ping'), 30_000);
      };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return;
        try {
          const msg = JSON.parse(e.data as string) as { type: string; data: WorldSnapshot };
          if (msg.type === 'snapshot') accept(msg.data);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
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

    // Show something immediately, then go live.
    api
      .get<WorldSnapshot>(`/world?island=${island}`)
      .then((s) => !closed && accept(s))
      .catch(() => undefined);
    connect();

    const onVisible = () => {
      if (document.visibilityState === 'visible' && ws?.readyState === WebSocket.OPEN) ws.send('snapshot');
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      closed = true;
      clearTimeout(retry);
      clearTimeout(poll);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', onVisible);
      ws?.close();
    };
  }, [island]);

  return { world, status, clockOffset };
}
