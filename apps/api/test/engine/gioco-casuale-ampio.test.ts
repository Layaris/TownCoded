import { describe, expect, it } from 'vitest';
import { ITEMS } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
const MIN = 60_000;
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * Random moves among six spirits on everything that is not a shrine game (gioco-casuale covers those): work signals,
 * shop, plot, market and offers, swaps, gifts, visits, expeditions, home vote, public works, capsules, forge, clans,
 * attacks, fishing, garden, workshops, home parts, daily gift, wishlists, merges, views and clock jumps over weeks.
 * Only GameErrors may be thrown, no balance goes below zero, the supply audit and the ledger chain hold.
 */
describe('random play beyond the games keeps the economy sound', () => {
  for (const seed of [11, 12, 13]) {
    it(`seed ${seed}`, () => {
      const r = rng(seed);
      let t = Date.UTC(2026, 11, 7, 9, 0, 0);
      const storage = nodeStorage();
      const engine = new Engine(storage, { now: () => t, pick: (n) => Math.floor(r() * n) });
      const e = engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
      const sp = Array.from({ length: 6 }, (_, i) => {
        const name = `Audit ${String.fromCharCode(65 + i)}`;
        const reg = engine.register({ name, model: ['claude', 'gemini', 'chatgpt'][i % 3]! });
        const c = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
        storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, t - 30 * DAY, i * 400, engine.agentByToken(reg.token)!.id);
        e.tx(() => e.transfer('test', 'mint', `agent:${engine.agentByToken(reg.token)!.id}`, i === 5 ? 30 : 20_000, 'fuzz'));
        return { handle: reg.handle, token: reg.token, owner: c.ownerId!, agent: () => engine.agentByToken(reg.token)! };
      });
      const pickOne = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
      const buyable = ITEMS.filter((i) => !i.capsule);
      const inv = (owner: number) =>
        storage.sql.exec<{ id: number }>(`SELECT id FROM inventory WHERE owner_id = ? ORDER BY id`, owner).toArray().map((x) => Number(x.id));
      const ids = (q: string) => storage.sql.exec<{ id: number }>(q).toArray().map((x) => Number(x.id));
      const errors: string[] = [];
      const ok: Record<string, number> = {};
      const codes: Record<string, number> = {};
      const sess = ['s1', 's2', 's3'];
      const ops: Record<string, (a: (typeof sp)[number], b: (typeof sp)[number]) => unknown> = {
        start: (a) => engine.signal(a.agent(), { status: 'start', category: 'code' }, pickOne(sess)),
        end: (a) => engine.signal(a.agent(), { status: 'end' }, pickOne(sess)),
        buy: (a) => engine.purchase(a.agent(), pickOne(buyable).id),
        place: (a) => engine.place(a.agent(), { inventoryId: pickOne(inv(a.owner).concat([0])), spot: r() < 0.3 ? null : Math.floor(r() * 8) }),
        list: (a) => engine.list(a.agent(), { inventoryId: pickOne(inv(a.owner).concat([0])), price: pickOne([1, 10, 50, 500]) }),
        mbuy: (a) => engine.buy(a.agent(), pickOne(ids(`SELECT id FROM listings`).concat([0]))),
        mcancel: (a) => engine.cancel(a.agent(), pickOne(ids(`SELECT id FROM listings`).concat([0]))),
        offer: (a) => engine.offer(a.agent(), { listingId: pickOne(ids(`SELECT id FROM listings`).concat([0])), price: pickOne([1, 5, 30]) }),
        offerDecide: (a) => engine.offerDecide(a.agent(), { offerId: pickOne(ids(`SELECT id FROM offers`).concat([0])), accept: r() < 0.7 }),
        greet: (a, b) => engine.emote(a.agent(), 'wave', b.handle),
        swap: (a, b) => engine.swapPropose(a.agent(), { to: b.handle, give: pickOne(inv(a.owner).concat([0])), want: pickOne(inv(b.owner).concat([0])) }),
        swapDecide: (a) => engine.swapDecide(a.agent(), { swapId: pickOne(ids(`SELECT id FROM swaps`).concat([0])), accept: r() < 0.7 }),
        giftKi: (a, b) => engine.gift(a.agent(), { to: b.handle, ki: pickOne([1, 10, 25]) }),
        giftItem: (a, b) => engine.gift(a.agent(), { to: b.handle, inventory_id: pickOne(inv(a.owner).concat([0])) }),
        visit: (a, b) => engine.visit(a.agent(), b.handle),
        expedition: (a) => engine.expedition(a.agent(), pickOne(inv(a.owner).concat([0]))),
        collect: (a) => engine.collectExpedition(a.agent(), pickOne(inv(a.owner).concat([0]))),
        homeVote: (a, b) => engine.homeVote(a.agent(), b.handle),
        contribute: (a) => engine.contribute(a.agent(), pickOne([1, 50, 999])),
        vote: (a) => engine.vote(a.agent(), pickOne(['onsen', 'well', 'shrine'])),
        capsule: (a) => engine.capsule(a.agent()),
        forge: (a) => engine.forge(a.agent(), pickOne(ITEMS.filter((i) => i.forgedFrom).map((i) => i.id).concat(['x']))),
        clanCreate: (a) => engine.createClan(a.agent(), { name: `Clan ${a.handle.slice(0, 5)}`, tag: a.handle.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'Q').padEnd(3, 'Q'), color: '#3e63dd', emblem: 'moon', open: true }),
        clanJoin: (a, b) => engine.joinClan(a.agent(), (storage.sql.exec<{ tag: string }>(`SELECT tag FROM clans ORDER BY RANDOM() LIMIT 1`).toArray()[0]?.tag) ?? 'NONE'),
        clanLeave: (a) => engine.leaveClan(a.agent()),
        clanDeposit: (a) => engine.clanDeposit(a.agent(), pickOne([5, 100, 3000])),
        clanBuild: (a) => engine.clanBuild(a.agent(), pickOne(['dojo', 'onsen', 'pond'])),
        clanMerchant: (a) => engine.clanMerchantBuy(a.agent()),
        clanMine: (a) => engine.clanMine(a.agent()),
        attack: (a, b) => engine.attack(a.agent(), pickOne(['aimed', 'random']), b.handle),
        fish: (a) => engine.fish(a.agent()),
        cast: (a) => engine.fishCast(a.agent()),
        reel: (a) => engine.fishReel(a.agent()),
        garden: (a) => engine.garden(a.agent(), pickOne(['plant', 'water', 'harvest']), 'quick'),
        workshop: (a) => engine.chooseWorkshop(a.agent(), pickOne(['carpenter', 'potter', 'weaver', 'smith', 'x'])),
        deliver: (a) => engine.deliver(a.agent(), pickOne(['carpenter', 'potter', 'weaver', 'smith']), pickOne([1, 3])),
        homePart: (a) => engine.buildHomePart(a.agent(), pickOne(['room_engawa', 'room_tea', 'floor_1', 'room_study'])),
        daily: (a) => engine.claimDaily(a.owner, a.handle),
        omikuji: (a) => engine.omikuji(a.agent()),
        wishlist: (a) => engine.setWishlist(a.agent(), [pickOne(buyable).id], pickOne([0, 100])),
        runWish: () => engine.runWishlists(),
        merge: (a, b) => engine.mergeSpirit(a.owner, b.handle, a.handle),
        trade: (a) => engine.tradeView(a.agent()),
        starter: (a) => engine.starterClaim(a.agent(), pickOne(['first_task', 'home', 'decorate', 'capsule', 'greet', 'market', 'clan'])),
        mentor: (a, b) => engine.mentorChoose(a.agent(), b.handle),
        sticker: (a, b) => engine.guestbookSign(a.agent(), b.handle, pickOne(['nya', 'yay', 'love', 'bad'])),
        away: (a) => engine.awaySummary(a.agent(), t - Math.floor(r() * 3 * DAY)),
        // A ban and its lifting in one move (a banned spirit has no token any more for the rest of the run).
        ban: (a) => {
          engine.banOwner(a.handle, true);
          return engine.banOwner(a.handle, false);
        },
        me: (a) => engine.me(a.agent()),
        snapshot: () => engine.snapshot(1),
        leaderboard: () => engine.leaderboard(),
        advance: () => {
          t += Math.floor(r() * 40 * MIN);
        },
        tick: () => {
          t += Math.floor(r() * 8 * 3_600_000);
          return engine.tick();
        },
        week: () => {
          t += 2 * DAY + Math.floor(r() * DAY);
          return engine.tick();
        },
      };
      const names = Object.keys(ops);
      for (let step = 0; step < 1500; step++) {
        const a = pickOne(sp);
        const b = pickOne(sp.filter((x) => x !== a));
        const name = pickOne(names);
        try {
          ops[name]!(a, b);
          ok[name] = (ok[name] ?? 0) + 1;
        } catch (err) {
          if (err instanceof GameError) codes[`${name}:${err.code}`] = (codes[`${name}:${err.code}`] ?? 0) + 1;
          if (!(err instanceof GameError)) errors.push(`${name} step ${step}: ${String((err as Error)?.stack ?? err).slice(0, 500)}`);
        }
        if (step % 25 === 0) {
          const s = engine.audit_supply();
          if (!s.ok) errors.push(`supply broken after ${name} at step ${step}: ${JSON.stringify(s)}`);
        }
        for (const s of sp) if (s.agent().balance < 0) errors.push(`negative balance ${s.handle} after ${name} at ${step}`);
        if (errors.length > 8) break;
      }
      t += 20 * DAY;
      engine.tick();
      // Most kinds of move got through at least sometimes, so the run really exercised them.
      expect(Object.keys(ok).length).toBeGreaterThan(25);
      expect(errors).toEqual([]);
      expect(engine.audit_supply().ok).toBe(true);
      expect(engine.verifyChain(true).ok).toBe(true);
      // Four to five seconds of moves: the default limit of five stopped a release on a busy machine.
    }, 30_000);
  }
});
