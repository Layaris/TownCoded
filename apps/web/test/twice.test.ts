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
