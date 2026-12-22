import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn(async () => ({}));
vi.mock('../src/api', () => ({ api: { post, get: async () => ({ vapidPublicKey: 'AQID' }) } }));
const { healPush, unsubscribePush } = await import('../src/push');

/** A phone: what it remembers, its permission and its subscription. */
let store: Map<string, string>;
let sub: { endpoint: string; options: object; unsubscribe: () => Promise<boolean> } | null;
let made = 0;
const device = (endpoint: string, key = [1, 2, 3]) => ({
  endpoint,
  options: { applicationServerKey: new Uint8Array(key).buffer },
  unsubscribe: async () => ((sub = null), true),
});
const permit = (permission: string) => vi.stubGlobal('Notification', { permission });

beforeEach(() => {
  post.mockClear();
  made = 0;
  sub = null;
  store = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  const reg = { active: {}, pushManager: { getSubscription: async () => sub, subscribe: async () => (sub = device(`new-${++made}`)) } };
  vi.stubGlobal('navigator', { serviceWorker: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg) } });
  vi.stubGlobal('window', { PushManager: class {}, Notification: class {} });
  permit('granted');
});

describe('notifications that stay on', () => {
  it('makes a new subscription when the phone dropped the old one', async () => {
    store.set('tc_push_registered', 'old');
    expect(await healPush('it')).toBe(true);
    expect(post).toHaveBeenCalledWith('/session/push', { endpoint: 'new-1' });
    // Once a day: opening the app again asks nothing.
    expect(await healPush('it')).toBe(true);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('tells the server about a subscription it may have forgotten, even after a failed call', async () => {
    sub = device('mine');
    store.set('tc_push_registered', '');
    expect(await healPush('it')).toBe(true);
    expect(post).toHaveBeenCalledWith('/session/push', { endpoint: 'mine' });
    expect(made).toBe(0);
  });

  it('replaces a subscription made for another server key', async () => {
    sub = device('stale', [9, 9, 9]);
    expect(await healPush('it')).toBe(true);
    expect(sub!.endpoint).toBe('new-1');
  });

  it('leaves alone who never turned them on, who turned them off and who blocked them', async () => {
    expect(await healPush('it')).toBe(false);
    sub = device('mine');
    store.set('tc_push_registered', 'mine');
    await unsubscribePush();
    post.mockClear();
    expect(await healPush('it')).toBe(false);
    store.set('tc_push_registered', 'mine');
    permit('denied');
    expect(await healPush('it')).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });
});
