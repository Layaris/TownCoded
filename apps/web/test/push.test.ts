import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../src/words/en';
import { it as it_ } from '../src/words/it';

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

describe('the words on the phone', () => {
  /** The service worker as the browser runs it, with one notice waiting. */
  const shown = async (lang: string, notice: object, more: object = {}) => {
    const heard: Record<string, (e: unknown) => void> = {};
    const seen: [string, { body: string }][] = [];
    const self = {
      location: { href: `https://towncoded.test/sw.js?lang=${lang}`, origin: 'https://towncoded.test' },
      addEventListener: (name: string, f: (e: unknown) => void) => (heard[name] = f),
      registration: { showNotification: async (title: string, o: { body: string }) => void seen.push([title, o]) },
    };
    const fetch = async () => ({ ok: true, json: async () => ({ notices: [notice], ...more }) });
    new Function('self', 'fetch', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(self, fetch);
    let done: unknown;
    heard.push!({ waitUntil: (p: unknown) => (done = p) });
    await done;
    return seen;
  };
  const data = {
    name: 'Kumo', from: 'Aki', to: 'Aki', with: 'Aki', rival: 'Aki', host: 'Aki', builder: 'Aki', winner: 'Aki', apprentice: 'Aki', tag: 'MK', vs: 'AB', ki: 5, price: 5, stake: 5, reward: 5, goal: 5, given: 5,
    minutes: 5, quiet: 5, left: 5, days: 5, done: 5, weeks: 5, votes: 5, level: 2, place: 1, charges: 3, model: 'claude', result: 'won',
  };

  it('tells every notice of the game in both languages, never by the name of its code', async () => {
    for (const [lang, words] of [['it', it_], ['en', en]] as const)
      for (const type of Object.keys(words.inbox.types)) {
        const [[title, { body }]] = (await shown(lang, { id: 1, type, read: false, data })) as [[string, { body: string }]];
        expect(title, `${lang} ${type}`).not.toBe('TownCoded');
        expect(`${title} ${body}`, `${lang} ${type}`).not.toMatch(/undefined|\bnull\b|NaN|_/);
      }
  });

  it('says something general about a notice it does not know', async () => {
    expect(await shown('it', { id: 1, type: 'brand_new', read: false, data })).toEqual([['TownCoded', expect.objectContaining({ body: 'È successo qualcosa sulle isole.' })]]);
  });
});
