import { describe, expect, it } from 'vitest';
import { ALBUM_PAGES, ITEMS, IsleGame, RULES, SHAPES, dealCandidates, hideProps, hillSpots, isWishable, landOf, readPlay, type GameEvent, type GameMessage, type GameView, type IsleGameKind } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import type { Contender } from '../../src/engine/fights.js';
import { zonedParts } from '../../src/engine/util.js';
import { Playground } from '../../src/playground.js';
import { nodeStorage } from '../node-storage.js';

const R = RULES.isle;
const DAY = 86_400_000;

/** A game with its players on foot. `random` 0: the first one has it. */
function game(kind: IsleGameKind, names = ['a', 'b'], opts: { night?: boolean; start?: boolean } = {}) {
  let now = 1_000_000;
  const said: { g: GameView; e?: GameEvent }[] = [];
  const g = new IsleGame(7, kind, 1, 0, !!opts.night, now, (view, e) => said.push({ g: view, e }), () => 0);
  names.forEach((n) => g.join({ handle: n, name: n, aura: null, style: 'fists' as const }, true, now));
  /** Where each one stands; repeated while time passes, as pages do. */
  const at = new Map<string, [number, number]>(names.map((n, i) => [n, [i * 5, 8]]));
  const step = (n: string, move?: number) => {
    const [x, z] = at.get(n)!;
    return g.step(n, [Math.round(x * 100), Math.round(z * 100), 0, 0, ...(move ? [move] : [])] as [number, number, number, number], now);
  };
  const pass = (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      now += Math.min(50, left);
      if (now % 200 < 50) for (const n of at.keys()) step(n);
      g.tick(now);
    }
  };
  if (opts.start !== false) {
    g.start(now);
    pass(kind === 'hide' ? R.hide.hideMs + 50 : R.readyMs + 50);
  }
  return { g, said, at, pass, step, now: () => now, view: () => g.view(now), events: (k: string) => said.flatMap(({ e }) => (e?.k === k ? [e] : [])) };
}

describe('Games on foot', () => {
  it('tag: a touch passes it on, whoever just passed it is safe for a while, the one who had it less wins', () => {
    const t = game('tag');
    expect(t.view()).toMatchObject({ phase: 'go', it: 0 });
    t.pass(10_000);
    expect(t.events('tag')).toHaveLength(0);
    t.at.set('b', [1.2, 8]);
    t.g.thrown('b', t.now());
    t.pass(400);
    expect(t.events('tag')).toMatchObject([{ by: 0, who: 1 }]);
    // Standing next to each other: it does not bounce back at once.
    t.pass(1500);
    expect(t.events('tag')).toHaveLength(1);
    t.pass(1600);
    expect(t.events('tag')).toHaveLength(2);
    t.at.set('b', [8, 9]);
    t.pass(R.tag.ms);
    expect(t.view()).toMatchObject({ phase: 'over', end: { winners: [1], off: false } });
    expect(t.g.results()).toEqual([
      { handle: 'a', won: false, tokens: R.pay.play, points: R.points.play },
      { handle: 'b', won: true, tokens: R.pay.play + R.pay.win, points: R.points.play + R.points.win },
    ]);
  });

  it('bomb: it goes from hand to hand, throws whoever holds it, and the last one with lives wins', () => {
    const t = game('bomb', ['a', 'b', 'c']);
    // With `random` 0 every fuse is the shortest.
    const [fuse] = R.bomb.fuseMs;
    expect(t.view()).toMatchObject({ phase: 'go', it: 0, bomb: { heat: 0, lives: [2, 2, 2] } });
    // The page is told how near it is, never the time.
    t.pass(fuse! * 0.6);
    expect(t.view().bomb!.heat).toBe(2);
    expect(JSON.stringify(t.view())).not.toMatch(/fuse|max/);
    t.at.set('b', [1.2, 8]);
    t.g.thrown('b', t.now());
    t.pass(400);
    expect(t.events('tag')).toMatchObject([{ by: 0, who: 1 }]);
    t.at.set('b', [5, 8]);
    t.g.thrown('b', t.now());
    t.pass(fuse! * 0.4);
    const [boom] = t.events('boom');
    expect(boom).toMatchObject({ who: 1, out: false });
    expect((boom as { push: number[][] }).push.map(([i]) => i)).toEqual([1]);
    expect(t.view()).toMatchObject({ it: null, bomb: { heat: 0, lives: [2, 1, 2] } });
    // A new one is lit, in other hands.
    t.pass(R.bomb.restartMs + 100);
    expect(t.events('lit')).toMatchObject([{ who: 0 }]);
    for (let i = 0; i < 9 && t.view().phase === 'go'; i++) t.pass(fuse! + R.bomb.restartMs + 100);
    const end = t.view();
    expect(end.phase).toBe('over');
    expect(end.end!.winners).toHaveLength(1);
    expect(end.bomb!.lives.filter((n) => n > 0)).toHaveLength(1);
    expect(t.g.results().filter((r) => r.won)).toHaveLength(1);
  });

  it('bomb: a pass never blows up at once, a short game with two gives three lives, and whoever leaves does not take the bomb away', () => {
    const t = game('bomb', ['a', 'b', 'c']);
    t.pass(R.bomb.fuseMs[0]! - 200);
    t.at.set('b', [1.2, 8]);
    t.g.thrown('b', t.now());
    t.pass(250);
    expect(t.view().it).toBe(1);
    t.at.set('b', [9, 8]);
    t.g.thrown('b', t.now());
    t.pass(R.bomb.graceMs - 300);
    expect(t.events('boom')).toHaveLength(0);
    t.g.leave('b', t.now());
    expect(t.view().it).not.toBe(1);
    t.pass(R.bomb.overMs + R.bomb.graceMs);
    expect(t.events('boom').length).toBeGreaterThan(0);
    expect(game('bomb').view().bomb!.lives).toEqual([3, 3]);
  });

  it('tag: a slide gets past the hand, and jumps across the island are not believed', () => {
    const t = game('tag');
    t.at.set('b', [-9, -9]);
    expect(t.step('b')).toBe(false);
    t.at.set('b', [5, 8]);
    t.step('b', 2);
    t.at.set('a', [4, 8]);
    t.g.thrown('a', t.now());
    t.pass(150);
    expect(t.events('tag')).toHaveLength(0);
  });

  it('hide and seek: decoys stand on free ground, the wrong one costs time, finding everybody wins', () => {
    for (let island = 1; island <= 6; island++) {
      const props = hideProps(island * 31, island, 0);
      expect(props.length).toBeGreaterThanOrEqual(12);
      expect(props).toEqual(hideProps(island * 31, island, 0));
      for (const p of props) expect(landOf(island, 0)(p.x, p.z)).toBe(true);
    }
    const t = game('hide', ['a', 'b', 'c']);
    expect(t.said.some(({ g }) => g.phase === 'hide')).toBe(true);
    expect(t.view().who.map((p) => p.shape)).toEqual([null, SHAPES[0], SHAPES[0]]);
    t.g.hear('b', '{"g":"shape"}', t.now());
    expect(t.view().who[1]!.shape).toBe(SHAPES[1]);
    // The hidden ones cannot grab, and too far there is nothing.
    t.g.hear('b', '{"g":"grab"}', t.now());
    expect(t.events('found')).toHaveLength(0);
    const prop = hideProps(7, 1, 0)[0]!;
    t.at.set('b', [-6, 9]);
    t.at.set('c', [-3, -8]);
    t.at.set('a', [prop.x, prop.z]);
    t.g.thrown('a', t.now());
    t.pass(4000);
    t.g.hear('a', '{"g":"grab"}', t.now());
    expect(t.events('wrong')).toMatchObject([{ by: 0, prop: 0 }]);
    for (const n of ['b', 'c']) {
      t.at.set('a', [...t.at.get(n)!]);
      t.pass(3500);
      t.g.hear('a', '{"g":"grab"}', t.now());
    }
    expect(t.events('found').map((e) => 'who' in e && e.who)).toEqual([1, 2]);
    expect(t.view()).toMatchObject({ phase: 'over', end: { winners: [0] } });
  });

  it('hide and seek: whoever is still hidden when time is up wins', () => {
    const t = game('hide');
    t.at.set('a', [0, -8]);
    t.pass(R.hide.ms + 100);
    expect(t.view()).toMatchObject({ phase: 'over', end: { winners: [1] } });
  });

  it('king of the hill: only who is alone on top scores, blows push the others off, the hill moves', () => {
    for (let island = 1; island <= 8; island++) expect(hillSpots(island, 0).length).toBeGreaterThanOrEqual(3);
    const t = game('hill', ['a', 'b', 'c']);
    const h = t.view().hill!;
    t.at.set('c', [h.x > 0 ? -9 : 9, h.z > 0 ? -9 : 9]);
    t.at.set('a', [h.x, h.z]);
    t.at.set('b', [h.x + 1.2, h.z]);
    t.pass(4000);
    expect(t.view().hill!.on).toBeNull();
    t.g.hear('a', '{"f":"fast"}', t.now());
    t.pass(300);
    expect(t.events('blow').some((e) => e.k === 'blow' && e.e.k === 'hit' && e.e.who === 1 && e.e.by === 0)).toBe(true);
    t.at.set('b', [h.x + 4, h.z]);
    t.pass(5000);
    expect(t.view().hill!.on).toBe(0);
    expect(t.view().who[0]!.score).toBeGreaterThanOrEqual(3);
    t.pass(R.hill.moveMs);
    const moved = t.view().hill!;
    expect(Math.hypot(moved.x - h.x, moved.z - h.z)).toBeGreaterThan(6);
    t.at.set('a', [moved.x, moved.z]);
    t.pass(R.hill.ms);
    expect(t.view()).toMatchObject({ phase: 'over', end: { winners: [0] } });
  });

  it('king of the hill: whoever has left is not struck any more, nor strikes', () => {
    const t = game('hill', ['a', 'b', 'c']);
    const h = t.view().hill!;
    t.at.set('a', [h.x, h.z]);
    t.at.set('b', [h.x + 1.2, h.z]);
    t.at.set('c', [h.x > 0 ? -9 : 9, h.z > 0 ? -9 : 9]);
    t.pass(3000);
    t.g.hear('b', '{"f":"fast"}', t.now());
    t.g.leave('b', t.now());
    t.g.hear('a', '{"f":"fast"}', t.now());
    t.pass(600);
    expect(t.events('blow').filter((e) => e.k === 'blow' && e.e.k === 'hit')).toHaveLength(0);
  });

  it('the ghost: one player is enough, each touch takes a veil and it blinks away, the last one catches it', () => {
    const t = game('ghost', ['a']);
    expect(t.view()).toMatchObject({ phase: 'go', ghost: { veils: R.ghost.veils } });
    // Somebody comes later: the hunt is open to all.
    t.g.join({ handle: 'late', name: 'late', aura: null, style: 'fists' as const }, true, t.now());
    for (let i = 0; i < R.ghost.veils; i++) {
      const w = t.view().ghost!;
      t.at.set('a', [w.x, w.z]);
      t.g.thrown('a', t.now());
      for (let n = 0; n < 200 && t.events('veil').length === i; n++) {
        const now = t.view().ghost!;
        t.at.set('a', [now.x, now.z]);
        t.pass(100);
      }
    }
    expect(t.events('veil')).toHaveLength(R.ghost.veils);
    expect(t.view()).toMatchObject({ phase: 'over', end: { winners: [0] } });
    expect(t.g.results()[0]!.tokens).toBe(R.pay.play + R.ghost.veils * R.pay.veil + R.pay.catch);
  });

  it('the ghost stays on the island and really runs away', () => {
    const t = game('ghost', ['a']);
    const land = landOf(1, 0);
    let near = 0;
    for (let i = 0; i < 400; i++) {
      const w = t.view().ghost!;
      expect(land(w.x, w.z)).toBe(true);
      const [x, z] = t.at.get('a')!;
      const far = Math.hypot(w.x - x, w.z - z);
      if (far < 1.5) near++;
      // A walk straight at it, a little slower than a spirit can go.
      const k = Math.min(1, 0.4 / (far || 1));
      t.at.set('a', [x + (w.x - x) * k, z + (w.z - z) * k]);
      t.pass(100);
    }
    expect(near).toBeLessThan(120);
  });

  it('needs two on foot, except on the game night; leaving early pays nothing', () => {
    const alone = game('tag', ['a']);
    expect(alone.view()).toMatchObject({ phase: 'over', end: { off: true } });
    expect(alone.g.results()).toEqual([]);
    const night = game('tag', ['a'], { night: true });
    expect(night.view()).toMatchObject({ kind: 'ghost', phase: 'go' });
    const three = game('tag', ['a', 'b', 'c']);
    three.pass(5000);
    three.g.hear('a', '{"g":"leave"}', three.now());
    expect(three.view().it).not.toBe(0);
    expect(three.view().phase).toBe('go');
    three.pass(20_000);
    three.g.leave('b', three.now());
    expect(three.view()).toMatchObject({ phase: 'over', end: { winners: [2] } });
    expect(three.g.results().map((r) => r.handle)).toEqual(['c']);
  });

  it('reads only its own words', () => {
    expect(readPlay('{"g":"grab"}')).toEqual({ word: 'grab' });
    expect(readPlay('{"t":-157}')).toEqual({ toss: -1.57 });
    for (const bad of ['{"g":"win"}', '{"t":"1"}', '[1,2]', '{"t":99999}', 4, null]) expect(readPlay(bad)).toBeNull();
  });
});

describe('The playground of an island', () => {
  function ground() {
    let now = 5_000_000;
    const island: any[] = [];
    const owners: { o: number; m: any }[] = [];
    const walking = new Set<number>();
    const people: Contender[] = [1, 2, 3].map((n) => ({ ownerId: n, handle: `p${n}`, name: `P${n}`, aura: null, style: 'fists' as const, island: 1, rings: 0 }));
    const paid: any[] = [];
    const g = new Playground({
      now: () => now,
      toOwner: (o, m) => owners.push({ o, m }),
      toIsland: (_, m) => island.push(m),
      here: () => people,
      walking: (o) => walking.has(o),
      fighting: () => false,
      done: (kind, players) => {
        paid.push({ kind, players });
        return new Map(players.map((p) => [p.handle, p.tokens]));
      },
    });
    const walk = (n: number, x: number, z: number) => {
      walking.add(n);
      return g.step(n, [x * 100, z * 100, 0, 0], () => people[n - 1]!);
    };
    const pass = (ms: number) => {
      for (let left = ms; left > 0; left -= 50) {
        now += 50;
        g.tick();
      }
    };
    return { g, island, owners, people, paid, walk, pass };
  }

  it('calls the others, starts with two, pays at the end and rests', () => {
    const p = ground();
    p.walk(1, 0, 8);
    p.g.start(p.people[0]!, 'tag');
    expect(p.owners.map(({ o, m }) => [o, m.type, m.from])).toEqual([[2, 'game_call', 'P1'], [3, 'game_call', 'P1']]);
    expect(() => p.g.start(p.people[1]!, 'hide')).toThrow(/already on/);
    expect(() => p.g.begin(p.people[0]!)).toThrow(/Two players/);
    const id = p.island.at(-1).g.id;
    p.walk(2, 5, 8);
    p.g.join(p.people[1]!, id);
    p.g.refuse(p.people[2]!);
    p.g.begin(p.people[0]!);
    for (let i = 0; i < (R.readyMs + R.tag.ms) / 1000 + 1; i++) {
      p.walk(1, 0, 8);
      p.walk(2, 5, 8);
      p.pass(1000);
    }
    expect(p.paid).toHaveLength(1);
    const last = (p.island as GameMessage[]).filter((m) => m.type === 'game').at(-1)!;
    expect(last.g.phase).toBe('over');
    expect(last.g.end!.tokens!.reduce((a, b) => a + b)).toBe(R.pay.play * 2 + R.pay.win);
    p.pass(R.overMs + 100);
    expect(p.g.busy).toBe(false);
    // The one who said no is not called by the same friend for a while.
    p.owners.length = 0;
    p.g.start(p.people[0]!, 'hill');
    expect(p.owners.map(({ o }) => o)).toEqual([2]);
  });

  it('when the only one who gathers leaves on foot, nobody is called to an empty game', () => {
    const { g, people, walk } = ground();
    walk(1, 0, 8);
    g.start(people[0]!, 'tag');
    expect(g.waiting(people[1]!)).toHaveLength(1);
    g.hear(1, '{"g":"leave"}');
    expect(g.waiting(people[1]!)).toHaveLength(0);
    expect(() => g.join(people[1]!, 1)).toThrow();
  });

  it('when the only one who gathers closes the page, the island is soon free for another game', () => {
    const { g, people, walk, pass } = ground();
    walk(1, 0, 8);
    g.start(people[0]!, 'tag');
    g.away(1);
    pass(5000);
    // A page read again in time finds its game.
    expect(g.waiting(people[1]!)).toHaveLength(1);
    walk(1, 0, 8);
    pass(RULES.isle.graceMs + 1000);
    expect(g.waiting(people[1]!)).toHaveLength(1);
    g.away(1);
    pass(RULES.isle.graceMs + 1000);
    expect(g.waiting(people[1]!)).toHaveLength(0);
    walk(2, 1, 8);
    expect(g.start(people[1]!, 'bomb').kind).toBe('bomb');
  });

  it('something thrown flies to whoever is in front, hits if they stay, misses if they move', () => {
    const p = ground();
    p.walk(1, 0, 8);
    p.walk(2, 5, 8);
    p.walk(3, 0, 13);
    p.g.hear(1, `{"t":${Math.round((Math.PI / 2) * 100)}}`);
    const toss = p.island.at(-1);
    expect(toss).toMatchObject({ type: 'toss', from: 'p1' });
    expect(toss.to[0]).toBeCloseTo(5, 1);
    // One at a time.
    p.g.hear(1, '{"t":0}');
    expect(p.island.filter((m) => m.type === 'toss')).toHaveLength(1);
    p.pass(500);
    const splat = p.island.find((m) => m.type === 'splat');
    expect(splat).toMatchObject({ who: 'p2', stun: R.toss.stunMs });
    expect(splat.push[0]).toBeGreaterThan(3);
    p.pass(2000);
    p.g.hear(1, '{"t":0}');
    p.walk(3, 3, 13);
    p.pass(600);
    expect(p.island.filter((m) => m.type === 'splat')).toHaveLength(1);
    expect(p.g.busy).toBe(false);
  });

  it('whoever walks while the ghost is about hunts it', () => {
    const p = ground();
    p.walk(1, 0, 8);
    p.g.haunt(1, 0);
    p.walk(2, 5, 8);
    expect(p.island.at(-1).g.who.map((w: any) => w.handle)).toEqual(['p1', 'p2']);
    p.pass(R.readyMs + 500);
    expect(p.island.some((m) => m.type === 'ghost')).toBe(true);
  });
});

function setup(start = Date.UTC(2026, 11, 22, 11, 0, 0)) {
  let t = start - 30 * DAY;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { handle: reg.handle, ownerId, agent: () => engine.agentByToken(reg.token)! };
  };
  const a = spirit('Player One'), b = spirit('Player Two');
  t = start;
  engine.tick();
  const sql = (q: string, ...v: (string | number | null)[]) => {
    // Behind the back of the engine: what it remembers of the tables is forgotten.
    (engine as unknown as { undone(): void }).undone();
    return storage.sql.exec(q, ...v);
  };
  return { engine, sql, a, b, now: () => t, set: (v: number) => (t = v), advance: (ms: number) => (t += ms) };
}
const code = (f: () => unknown) => {
  try {
    f();
    return 'ok';
  } catch (e) {
    return (e as { code: string }).code;
  }
};

describe('Island tokens', () => {
  const win = (w: ReturnType<typeof setup>, who: { handle: string; ownerId: number }, tokens = 6) =>
    w.engine.isleDone('tag', [{ handle: who.handle, ownerId: who.ownerId, won: true, tokens, points: 4 }]).get(who.handle);

  it('stop at the cap of the day, start again the next one, and never touch the Ki', () => {
    const w = setup();
    const ki = w.engine.profile(w.a.handle).agent.ki;
    expect([win(w, w.a), win(w, w.a), win(w, w.a), win(w, w.a), win(w, w.a)]).toEqual([6, 6, 6, 2, 0]);
    expect(w.engine.isleView(w.a.agent()).tokens).toEqual({ have: 20, today: 20, cap: R.dayCap });
    w.advance(DAY);
    expect(win(w, w.a)).toBe(6);
    expect(w.engine.isleView(w.a.agent()).tokens).toMatchObject({ have: 26, today: 6 });
    // During the game night there is room for more.
    w.engine.isleSet({ night: w.now() });
    expect(win(w, w.a, 40)).toBe(R.nightCap - 6);
    expect(w.engine.profile(w.a.handle).agent.ki).toBe(ki);
    expect(w.engine.audit_supply().ok).toBe(true);
  });

  it('buy hats and trophies once each; Ki, capsules, deals, wishes and the album never touch them', () => {
    const w = setup();
    const items = ITEMS.filter((i) => i.tokens);
    expect(items.length).toBeGreaterThanOrEqual(6);
    for (const i of items) {
      expect(i.price).toBe(0);
      expect(i.tradable).toBe(false);
      expect(isWishable(i)).toBe(false);
      expect(dealCandidates()).not.toContain(i);
      expect(ALBUM_PAGES.some((p) => p.entries.includes(`item:${i.id}`))).toBe(false);
      expect(code(() => w.engine.purchase(w.a.agent(), i.id))).toBe('tokens_only');
    }
    expect(code(() => w.engine.tokenBuy(w.a.agent(), 'isle_frog'))).toBe('few_tokens');
    expect(code(() => w.engine.tokenBuy(w.a.agent(), 'kasa'))).toBe('unknown_item');
    w.engine.isleTrial('tokens');
    const view = w.engine.tokenBuy(w.a.agent(), 'isle_frog');
    expect(view.tokens.have).toBe(999 - 45);
    expect(view.shop.find((i) => i.id === 'isle_frog')!.owned).toBe(true);
    expect(w.engine.profile(w.a.handle).agent.head).toBe('isle_frog');
    expect(code(() => w.engine.tokenBuy(w.a.agent(), 'isle_frog'))).toBe('already_owned');
    w.engine.tokenBuy(w.a.agent(), 'isle_cup');
    expect(w.engine.me(w.a.agent()).plot!.items.map((i) => i.item)).toContain('isle_cup');
    // Nobody can propose a swap for it.
    expect(w.engine.plotItems(w.a.handle).items.map((i) => i.item)).not.toContain('isle_cup');
    expect(w.engine.shop(w.a.agent()).items.map((i) => i.id)).toContain('isle_frog');
    expect(w.engine.shop(w.b.agent()).items.map((i) => i.id)).not.toContain('isle_frog');
    expect(w.engine.audit_supply().ok).toBe(true);
    expect(w.engine.verifyChain(true).ok).toBe(true);
  });

  it('the best of a week wears the crown for the next one', () => {
    const w = setup();
    win(w, w.b);
    win(w, w.b);
    win(w, w.a);
    const view = w.engine.isleView(w.a.agent());
    expect(view.board.map((r) => [r.handle, r.points, r.wins])).toEqual([[w.b.handle, 8, 2], [w.a.handle, 4, 1]]);
    expect(view.games.tag).toHaveLength(2);
    expect(view.games.hill).toHaveLength(0);
    expect(view.me).toMatchObject({ handle: w.a.handle });
    const crowned = () => w.engine.snapshot(1).agents.filter((x) => x.champion).map((x) => x.handle);
    expect(crowned()).toEqual([]);
    w.advance(7 * DAY);
    w.engine.tick();
    expect(crowned()).toEqual([w.b.handle]);
    expect(w.engine.isleView(w.a.agent())).toMatchObject({ champion: { handle: w.b.handle }, board: [] });
    // With the name: without it the inbox said "undefined is the champion".
    expect(w.engine.notices(w.b.ownerId).notices.find((n) => n.type === 'isle_champion')?.data).toMatchObject({ name: expect.any(String) });
    w.advance(7 * DAY);
    w.engine.tick();
    expect(crowned()).toEqual([]);
  });

  it('the best of a month gets the statue, as they looked that day', () => {
    const w = setup();
    const statue = () => w.engine.snapshot(1).island.statue!;
    w.engine.tick();
    expect(statue()).toMatchObject({ lead: null, champion: null });
    win(w, w.b);
    win(w, w.b);
    win(w, w.a);
    const month = statue().month;
    expect(statue()).toMatchObject({ lead: { handle: w.b.handle, points: 8 }, champion: null });
    w.sql(`UPDATE agents SET head = 'isle_frog' WHERE id = ?`, w.b.agent().id);
    w.advance(32 * DAY);
    w.engine.tick();
    expect(statue()).toMatchObject({ lead: null, champion: { handle: w.b.handle, month, points: 8, head: 'isle_frog' } });
    expect(w.engine.notices(w.b.ownerId).notices.find((n) => n.type === 'isle_statue')?.data).toMatchObject({ name: expect.any(String) });
    // Stone does not change clothes, and stays for as long as nobody else plays.
    w.sql(`UPDATE agents SET head = NULL WHERE id = ?`, w.b.agent().id);
    w.advance(32 * DAY);
    w.engine.tick();
    expect(statue().champion).toMatchObject({ handle: w.b.handle, head: 'isle_frog' });
    win(w, w.a);
    w.advance(32 * DAY);
    w.engine.tick();
    expect(statue().champion).toMatchObject({ handle: w.a.handle, points: 4, head: null });
    // Whoever leaves the town leaves the square too: the champion before comes back.
    w.sql(`UPDATE agents SET revoked = 1 WHERE id = ?`, w.a.agent().id);
    expect(statue().champion).toMatchObject({ handle: w.b.handle });
    expect(w.engine.audit_supply().ok).toBe(true);
  });

  it('with the same points the statue goes to who won more, then to who got there first', () => {
    const w = setup();
    w.engine.tick();
    const month = w.engine.snapshot(1).island.statue!.month;
    const put = (id: number, wins: number, at: number) => w.sql(`INSERT OR REPLACE INTO isle_months VALUES (?, ?, 9, ?, ?)`, month, id, wins, at);
    const lead = () => w.engine.snapshot(1).island.statue!.lead!.handle;
    put(w.a.agent().id, 1, 5);
    put(w.b.agent().id, 2, 9);
    expect(lead()).toBe(w.b.handle);
    put(w.a.agent().id, 2, 5);
    expect(lead()).toBe(w.a.handle);
  });
});

describe('Secret times', () => {
  it('the game night changes every day, never at night, and the ghosts come by day', () => {
    const w = setup();
    const minutes: number[] = [];
    let ghosts = 0;
    for (let d = 0; d < 60; d++) {
      // Followed the way the world does: look, then sleep until the next time.
      for (let guard = 0; guard < 20; guard++) {
        const due = w.engine.isleDue();
        const at = zonedParts(w.now(), 'Europe/Rome');
        const clock = at.hour * 60 + at.minute;
        if (due.night && !due.done.length) {
          minutes.push(clock);
          w.engine.isleNightDone(1);
        }
        if (due.ghost) {
          ghosts++;
          expect(clock).toBeGreaterThanOrEqual(R.ghosts.from * 60);
          expect(clock).toBeLessThanOrEqual(R.ghosts.to * 60 + 1);
          w.engine.isleGhost(null);
        }
        if (due.next == null) break;
        w.set(due.next);
      }
      const p = zonedParts(w.now(), 'Europe/Rome');
      w.set(Date.UTC(p.year, p.month - 1, p.day + 1, 3));
    }
    expect(minutes.length).toBeGreaterThanOrEqual(59);
    expect(ghosts).toBeGreaterThan(100);
    expect(new Set(minutes).size).toBeGreaterThan(30);
    for (const [i, m] of minutes.entries()) {
      expect(m).toBeGreaterThanOrEqual(R.night.from * 60);
      expect(m).toBeLessThanOrEqual(R.night.to * 60 + 1);
      if (i) expect(Math.abs(m - minutes[i - 1]!)).toBeGreaterThanOrEqual(R.night.apart);
    }
  });

  it('tells the players ten minutes before, once, unless they turned it off', () => {
    const w = setup();
    w.engine.setNotifyPrefs(w.b.ownerId, { game_night: false });
    w.engine.isleSet({ night: w.now() + R.night.noticeMs - 5000, told: false, done: [], ghosts: [] });
    const told = (o: number) => w.engine.notices(o).notices.filter((n) => n.type === 'game_night').length;
    expect(w.engine.isleDue()).toMatchObject({ night: false, next: w.now() + R.night.noticeMs - 5000 });
    w.engine.isleDue();
    expect([told(w.a.ownerId), told(w.b.ownerId)]).toEqual([1, 0]);
    w.advance(R.night.noticeMs);
    expect(w.engine.isleDue()).toMatchObject({ night: true, done: [] });
    w.engine.isleNightDone(1);
    expect(w.engine.isleDue().done).toEqual([1]);
    expect(w.engine.isleView(w.a.agent()).nightUntil).toBeGreaterThan(w.now());
    w.advance(R.night.ms);
    expect(w.engine.isleDue().night).toBe(false);
  });

  it('a ghost that finds nobody waits; a world born today has no surprises yet', () => {
    const w = setup();
    w.engine.isleSet({ ghosts: [w.now() - 1000] });
    expect(w.engine.isleDue().ghost).toBe(true);
    w.engine.isleGhost(w.now() + 90_000);
    expect(w.engine.isleDue()).toMatchObject({ ghost: false });
    w.advance(90_000);
    expect(w.engine.isleDue().ghost).toBe(true);
    const t = Date.UTC(2026, 11, 22, 11);
    const young = new Engine(nodeStorage(), { now: () => t });
    expect(young.isleDue()).toEqual({ night: false, done: [], ghost: false, next: null });
  });
});
