/**
 * Phone and computer notifications (Web Push): turning them on, and keeping them on. Phones drop a subscription now and then
 * (an update of the system, the app added again to the Home Screen) and the server forgets the ones its pings bounce off, while
 * the page went on saying "on". So whoever turned them on gets the subscription checked again, and made again if it is gone.
 */
import { api, type ClientConfig } from './api';
import type { Lang } from './i18n';
import { registerSw } from './pwa';

/** The endpoint the server last accepted. '' = turned off here, missing = never turned on (or before this was kept). */
const OK_KEY = 'tc_push_registered';
const CHECKED_KEY = 'tc_push_checked';
/** A daily check is enough: each one is a write on the server. */
const CHECK_MS = 20 * 3_600_000;

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const keep = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable: checked again next time
  }
};

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** The subscription of this device, sent to the server; a new one is made when there is none. Needs the permission. */
export async function subscribePush(lang: Lang, vapidKey: string): Promise<void> {
  const reg = (await registerSw(lang)) ?? (await navigator.serviceWorker.register('/sw.js'));
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) };
  // Subscribing right after registering fails while the worker is still installing.
  const ready = reg.active ? reg : await navigator.serviceWorker.ready;
  let sub = await ready.pushManager.getSubscription();
  // Made for another server key: every ping would be refused.
  const made = sub?.options?.applicationServerKey;
  if (sub && made && String(new Uint8Array(made)) !== String(options.applicationServerKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await ready.pushManager.subscribe(options);
  await api.post('/session/push', { endpoint: sub.endpoint });
  keep(OK_KEY, sub.endpoint);
  keep(CHECKED_KEY, String(Date.now()));
}

/**
 * Checks the notifications of someone who turned them on; true when they work. Never asks for the permission and does nothing for
 * those who turned them off. A failure (no network, signed out) changes nothing: the next opening tries again.
 */
export async function healPush(lang: Lang, config?: ClientConfig | null, now = false): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  try {
    const known = read(OK_KEY);
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    // Turning them off removes the subscription too: one still here means they are wanted.
    if (!sub && !known) return false;
    const fresh = Date.now() - Number(read(CHECKED_KEY) ?? 0) < CHECK_MS;
    if (sub && sub.endpoint === known && fresh && !now) return true;
    const key = (config ?? (await api.get<ClientConfig>('/config'))).vapidPublicKey;
    if (!key) return false;
    await subscribePush(lang, key);
    return true;
  } catch {
    return false;
  }
}

export async function unsubscribePush(): Promise<void> {
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
  // First of all: from here on nothing turns them on again by itself.
  keep(OK_KEY, '');
  if (!sub) return;
  await api.post('/session/push/remove', { endpoint: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe();
}
