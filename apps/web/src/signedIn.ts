import { api } from './api';

type Probe = Record<string, unknown>;

/**
 * One cheap probe shared by the daily gift and the chat (no Durable Object call without a cookie).
 * It is cached for the page, but never across a change of day (Rome time, as the server), never after a
 * successful claim (the claim answer replaces it) and never forever after a transient error: a failed probe
 * answers "not signed in" and is retried with a growing pause, so an outage does not mean a request loop.
 */
let probe: Promise<Probe> | null = null;
let probeDay = '';
let probeAt = 0;
let retryMs = 15_000;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const CLAIMED_KEY = 'tc_daily_claimed_at';
/** Back from another tab or app: ask again if the answer is older than this (another tab may have claimed). */
const STALE_MS = 60_000;

const romeDay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const notify = () => window.dispatchEvent(new Event('tc-session'));

export function sessionDaily(): Promise<Probe> {
  const day = romeDay();
  if (probe && probeDay !== day) probe = null;
  if (!probe) {
    probeDay = day;
    probeAt = Date.now();
    const p: Promise<Probe> = api
      .get<Probe>('/session/daily')
      .then((r) => {
        retryMs = 15_000;
        return r;
      })
      .catch(() => {
        // Do not keep the failure: drop it and let listeners ask again after a pause (doubling up to 5 minutes).
        if (probe === p) {
          probe = null;
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            retryTimer = null;
            notify();
          }, retryMs);
          retryMs = Math.min(retryMs * 2, 5 * 60_000);
        }
        return { signedIn: false };
      });
    probe = p;
  }
  return probe;
}

/** Call after signing in or out: listeners (gift, chat) probe again. */
export function resetSessionProbe(): void {
  probe = null;
  notify();
}

/** Call with the answer of a successful claim: every gift on the page (and other tabs) shows it as taken. */
export function setSessionDaily(status: Probe): void {
  probe = Promise.resolve(status);
  probeDay = romeDay();
  probeAt = Date.now();
  try {
    localStorage.setItem(CLAIMED_KEY, String(Date.now()));
  } catch {
    // storage unavailable: other tabs refresh when they come back into view
  }
  notify();
}

if (typeof window !== 'undefined') {
  // Another tab claimed the gift: drop our copy.
  window.addEventListener('storage', (e) => {
    if (e.key === CLAIMED_KEY) resetSessionProbe();
  });
  // Back into view after a while (or on a new day): ask again.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !probe) return;
    if (Date.now() - probeAt > STALE_MS || probeDay !== romeDay()) resetSessionProbe();
  });
}
