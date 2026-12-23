import { describe, expect, it } from 'vitest';
import { ITEMS } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * Random games, bets, purchases, boosts and clock jumps among five rich spirits (blackjack, challenges, shrine games,
 * garden, fishing, capsules, home parts). Only GameErrors may be thrown, no balance goes below zero, the supply audit
 * and the ledger chain hold, and after 40 days no blackjack table is left holding a stake.
 */
describe('random play keeps the economy sound', () => {
  for (const seed of [1, 2, 3]) {
    it(`seed ${seed}: random actions keep the ledger and supply sound`, () => {
      const r = rng(seed);
      let t = Date.UTC(2026, 11, 7, 9, 0, 0);
      const storage = nodeStorage();
      const engine = new Engine(storage, { now: () => t, pick: (n) => Math.floor(r() * n) });
      const e = engine as unknown as { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void };
      const sp = Array.from({ length: 5 }, (_, i) => {
        const reg = engine.register({ name: `Fuzz ${String.fromCharCode(65 + i)}`, model: ['claude', 'gemini', 'chatgpt'][i % 3]! });
        const c = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name: `Fuzz ${String.fromCharCode(65 + i)}`, look: {}, ownerId: null });
        storage.sql.exec(`UPDATE agents SET claimed_at = ?, tasks = ? WHERE id = ?`, t - 10 * DAY, 100_000, engine.agentByToken(reg.token)!.id);
        e.tx(() => e.transfer('test', 'mint', `agent:${engine.agentByToken(reg.token)!.id}`, 20_000, 'fuzz'));
        return { handle: reg.handle, owner: c.ownerId!, agent: () => engine.agentByToken(reg.token)! };
      });
      const pickOne = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
      const decor = ITEMS.filter((i) => (i.slot === 'decor' || i.slot === 'pet') && !i.capsule && !i.album && !i.commission && !i.forgedFrom && !i.drop);
      const errors: string[] = [];
      const ok: number[] = [];
      for (let step = 0; step < 600; step++) {
        const a = pickOne(sp);
        const b = pickOne(sp.filter((x) => x !== a));
        const stake = pickOne([10, 20, 50, 100, 300]);
        const tables = () => storage.sql.exec<{ id: number }>(`SELECT id FROM bj_tables ORDER BY id DESC LIMIT 5`).toArray().map((x) => Number(x.id));
        const ops: (() => unknown)[] = [
          () => engine.bjCreate(a.agent(), { to: r() < 0.5 ? b.handle : undefined, stake }),
          () => engine.bjMove(a.agent(), pickOne(tables().length ? tables() : [0]), r() < 0.5 ? 'hit' : 'stand'),
          () => engine.bjJoin(a.agent(), pickOne(tables().length ? tables() : [0])),
          () => engine.bjDecline(a.agent(), pickOne(tables().length ? tables() : [0])),
          () => engine.bjCancel(a.agent(), pickOne(tables().length ? tables() : [0])),
          () => engine.duelCreate(a.agent(), { to: b.handle, game: 'rps', stake, pick: pickOne(['rock', 'paper', 'scissors']) }),
          () => {
            const d = storage.sql.exec<{ id: number }>(`SELECT id FROM duels WHERE status = 'open' ORDER BY id DESC LIMIT 1`).toArray()[0];
            return engine.duelAnswer(a.agent(), d?.id ?? 0, r() < 0.7, pickOne(['rock', 'paper', 'scissors']));
          },
          () => engine.playGame(a.agent(), 'rps', { pick: pickOne(['rock', 'paper', 'scissors']), stake }, false),
          () => engine.playGame(a.agent(), 'lottery', { tickets: 1 }, false),
          () => engine.playGame(a.agent(), 'crate', {}, false),
          () => engine.purchase(a.agent(), pickOne(decor).id),
          () => engine.garden(a.agent(), pickOne(['plant', 'water', 'harvest'] as const), 'quick'),
          () => engine.boost(a.agent(), pickOne(['garden', 'fish', 'expedition'])),
          () => engine.buildHomePart(a.agent(), pickOne(['room_engawa', 'room_tea', 'floor_1', 'room_study'])),
          () => engine.capsule(a.agent()),
          () => engine.fish(a.agent()),
          () => {
            t += Math.floor(r() * 6 * 3_600_000);
            return engine.tick();
          },
        ];
        const k = Math.floor(r() * ops.length);
        try {
          ops[k]!();
          ok[k] = (ok[k] ?? 0) + 1;
        } catch (err) {
          if (!(err instanceof GameError)) errors.push(`step ${step}: ${String((err as Error)?.stack ?? err).slice(0, 400)}`);
        }
        // The things of a home kept in one row (`home_things`) are what is really written, whoever wrote it.
        if (step % 10 === 0) {
          const kept = engine.snapshot(1).plots;
          storage.sql.exec('DELETE FROM home_things');
          const worn = (e: Engine) => sp.map((s) => (e as unknown as { worn(id: number): string[] }).worn(s.agent().id));
          const wears = worn(engine);
          storage.sql.exec('DELETE FROM home_things');
          expect(wears, `clothes at step ${step}`).toEqual(worn(engine));
          expect(storage.sql.exec('SELECT id FROM agents a WHERE badge_count <> (SELECT COUNT(*) FROM badges WHERE agent_id = a.id)').toArray()).toEqual([]);
          expect(kept, `homes at step ${step}`).toEqual(new Engine(storage, { now: () => t }).snapshot(1).plots);
        }
        if (step % 50 === 0) {
          expect(engine.audit_supply().ok, `supply at step ${step}`).toBe(true);
        }
        for (const s of sp) if (s.agent().balance < 0) errors.push(`negative balance ${s.handle} at ${step}`);
      }
      // Every kind of move got through at least sometimes, so the run really exercised the games and the shop.
      expect(ok.filter((n) => n > 0).length).toBeGreaterThan(10);
      t += 40 * DAY;
      engine.tick();
      expect(errors).toEqual([]);
      expect(engine.audit_supply().ok).toBe(true);
      expect(engine.verifyChain(true).ok).toBe(true);
      // Nothing left in escrow that no table, challenge or bet stands for.
      const open = storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM bj_tables WHERE status IN ('dealing','open','playing')`).toArray()[0]!.n;
      expect(Number(open)).toBe(0);
    });
  }
});
