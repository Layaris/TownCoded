import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, openPosts } from '../src/api';

/** A double click sends the same write twice: only one leaves, and both hear the same answer. */
describe('writes on their way', () => {
  afterEach(() => vi.unstubAllGlobals());
  const site = (status = 200) => {
    const answers: (() => void)[] = [];
    const sent = vi.fn((_: string, init: RequestInit) => new Promise((done) => answers.push(() => done(new Response(status === 200 ? String(init.body) : '{"error":"gone","message":"Gone"}', { status })))));
    vi.stubGlobal('fetch', sent);
    return { sent, answer: () => answers.splice(0).forEach((a) => a()) };
  };

  it('the same press twice is one, another press is another, and later it can be done again', async () => {
    const { sent, answer } = site();
    const buy = { action: 'buy', listing_id: 'lst_1', price: 10 };
    const both = [api.post('/session/act', buy), api.post('/session/act', { ...buy })];
    const other = api.post('/session/act', { ...buy, listing_id: 'lst_2' });
    expect([sent.mock.calls.length, openPosts()]).toEqual([2, 2]);
    answer();
    expect(await Promise.all([...both, other])).toEqual([buy, buy, { ...buy, listing_id: 'lst_2' }]);
    expect(openPosts()).toBe(0);
    const again = api.post('/session/act', buy);
    expect(sent.mock.calls.length).toBe(3);
    answer();
    await again;
  });

  it('a refused one does not stay in the way', async () => {
    const { sent, answer } = site(404);
    const first = api.post('/x').catch((e: Error) => e.message);
    answer();
    expect(await first).toBe('Gone');
    const next = api.post('/x').catch(() => 'again');
    answer();
    expect([await next, sent.mock.calls.length, openPosts()]).toEqual(['again', 2, 0]);
  });
});

/** A phone in a tunnel: a read asks again by itself, a write never does. */
describe('the line drops for a moment', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const answers = (...all: (Response | Error)[]) => {
    vi.useFakeTimers();
    const sent = vi.fn(async () => {
      const a = all.shift()!;
      if (a instanceof Error) throw a;
      return a;
    });
    vi.stubGlobal('fetch', sent);
    return sent;
  };
  const page = () => new Response('<h1>Sign in to the Wi-Fi</h1>', { status: 200 });

  it('a read gets its answer at the third time, also behind a page that is not ours', async () => {
    const sent = answers(new TypeError('Failed to fetch'), page(), new Response('{"clans":[]}'));
    const got = api.get('/clans');
    await vi.runAllTimersAsync();
    expect([await got, sent.mock.calls.length]).toEqual([{ clans: [] }, 3]);
  });

  it('a no of the town is a no, and what is bought is never bought again', async () => {
    const no = answers(new Response('{"error":"clan_not_found","message":"No"}', { status: 404 }));
    await expect(api.get('/clans/XX')).rejects.toMatchObject({ code: 'clan_not_found' });
    expect(no.mock.calls.length).toBe(1);
    const buy = answers(new TypeError('Failed to fetch'));
    await expect(api.post('/session/act', { action: 'buy' })).rejects.toThrow('Failed to fetch');
    expect(buy.mock.calls.length).toBe(1);
  });

  it('a run that is over is told again until the line is back, but a no stays a no', async () => {
    const down = () => new TypeError('Failed to fetch');
    const sent = answers(down(), down(), down(), new Response('{"best":true}'));
    const got = api.finish({ action: 'lap', ms: 9 });
    await vi.runAllTimersAsync();
    expect([await got, sent.mock.calls.length]).toEqual([{ best: true }, 4]);
    const no = answers(new Response('{"error":"lap_day","message":"No"}', { status: 409 }));
    await expect(api.finish({ action: 'lap', ms: 9 })).rejects.toMatchObject({ code: 'lap_day' });
    expect(no.mock.calls.length).toBe(1);
  });
});
