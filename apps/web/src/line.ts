const PING_MS = 50_000;
/** How long the town may take to answer when the phone says that the network is back. */
const ANSWER_MS = 4000;
/** The network is back for the device, or another line of this page has found the town again. */
const BACK = ['online', 'tc-line'];
export const lineBack = () => window.dispatchEvent(new Event('tc-line'));

/**
 * Keeps an eye on a live line. A phone that slept or changed network keeps a socket that looks open and carries nothing:
 * the page went on showing "live" over a still island. The ping is answered by the runtime, without waking the town.
 * `again` opens a new line; `heard()` is to be called at every message.
 */
export function watchLine(socket: () => WebSocket | null, again: () => void): { heard: () => void; stop: () => void } {
  /** When the question still without an answer was made. */
  let asked = 0;
  let check: ReturnType<typeof setTimeout> | undefined;
  const open = () => socket()?.readyState === WebSocket.OPEN;
  const ask = () => {
    asked ||= Date.now();
    socket()!.send('ping');
  };
  const beat = setInterval(() => {
    if (!open()) return;
    // Timers sleep in a hidden page: only a ping that had all its time to be answered counts.
    if (asked && Date.now() - asked >= PING_MS - 1000) return again();
    ask();
  }, PING_MS);
  const back = () => {
    clearTimeout(check);
    if (!open()) return socket()?.readyState === WebSocket.CONNECTING ? undefined : again();
    ask();
    check = setTimeout(() => asked && open() && again(), ANSWER_MS);
  };
  for (const e of BACK) window.addEventListener(e, back);
  return {
    heard: () => (asked = 0),
    stop: () => {
      clearInterval(beat);
      clearTimeout(check);
      for (const e of BACK) window.removeEventListener(e, back);
    },
  };
}
