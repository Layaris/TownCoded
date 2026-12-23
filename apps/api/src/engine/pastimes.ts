import { CROPS, RIDE_MS, RULES, rideGoals, scoreRide, scoreTaiko, TAIKO_MS, taikoGoals, type CraneGift, type KittenNews, type RideResult, type SoloView, type TaikoResult } from '@towncoded/shared';
import { EngineAbyss } from './abyss.js';
import { fail, safeJson, tradeOf, type AgentRow } from './types.js';
import { dayKey, randomInt, weekNumber, weekStartAfter } from './util.js';

interface Goal { points: number; tokens: number }
/** Tokens already given for the goals of the week, by game (one row a human, kind `solo` of `extras`). */
type Paid = Record<string, { week: number; paid: number }>;

interface Parcel { day: string; n: number; at: number; gift?: CraneGift | null }

/** By owner: where it is, the day it was hidden, and who found it on `day`. */
type Kittens = Record<string, { at: readonly [number, number]; hid: string; day: string; found: number[] }>;

/** Things to do alone, with a weekly board where only the best score stays: archery from the saddle. */
export abstract class EnginePastimes extends EngineAbyss {
  private soloView(game: string, agent: AgentRow, limit: number, goals: readonly Goal[]): SoloView {
    const now = this.now(), week = weekNumber(now, this.tz), paid = this.extra<Paid>(agent.owner_id!, 'solo', {})[game];
    return {
      week,
      endsAt: weekStartAfter(now, 1, this.tz),
      board: this.bests(game, week, limit),
      best: Number(this.get<{ score: number }>(`SELECT score FROM bests WHERE game = ? AND week = ? AND agent_id = ?`, game, week, agent.id)?.score ?? 0),
      paid: paid?.week === week ? paid.paid : 0,
      all: goals.reduce((n, g) => n + g.tokens, 0),
    };
  }

  /** Keeps a score, pays the goals reached for the first time this week and tells the island when the first place changes hands. */
  private soloDone(game: string, agent: AgentRow, points: number, goals: readonly Goal[], news: string) {
    const week = weekNumber(this.now(), this.tz), owner = agent.owner_id!;
    const leader = this.bests(game, week, 1)[0];
    const record = points > 0 && this.keepBest(game, week, agent.id, points);
    const all = this.extra<Paid>(owner, 'solo', {}), paid = all[game]?.week === week ? all[game]!.paid : 0;
    const owed = Math.max(0, goals.reduce((n, g) => n + (points >= g.points ? g.tokens : 0), 0) - paid);
    const got = owed ? this.giveTokens(owner, owed) : 0;
    if (got) this.setExtra(owner, 'solo', { ...all, [game]: { week, paid: paid + got } });
    const first = record && (!leader || points > leader.score);
    if (first && leader && leader.handle !== agent.handle) this.event(this.islandOfAgent(agent), news, agent.id, { points, from: leader.name });
    return { record, first, got, later: owed - got };
  }

  protected everRode(ownerId: number): boolean {
    return !!this.extra<{ at?: number }>(ownerId, 'ride', {}).at;
  }
  rideView(agent: AgentRow): SoloView {
    return this.soloView('yabusame', agent, RULES.yabusame.board, RULES.yabusame.goals);
  }
  rideFinish(agent: AgentRow, week: unknown, arrows: unknown): RideResult {
    const done = this.tx(() => {
      if (week !== weekNumber(this.now(), this.tz)) fail(409, 'ride_week', 'A new week has started: the track has changed.');
      const score = scoreRide(week as number, arrows);
      if (!score) fail(400, 'bad_ride', 'These are not the arrows of a ride.');
      // Nobody can have finished sooner than the gallop lasts.
      const all = this.extra<{ at?: number }>(agent.owner_id!, 'ride', {}), now = this.now();
      if (all.at && now - all.at < RIDE_MS) fail(429, 'too_soon', 'The mount is still catching its breath.');
      this.setExtra(agent.owner_id!, 'ride', { at: now });
      return { score, goals: rideGoals(score.points), ...this.soloDone('yabusame', agent, score.points, RULES.yabusame.goals, 'archery_record') };
    });
    return { ...this.rideView(agent), ...done };
  }

  protected everDrummed(ownerId: number): boolean {
    return !!this.extra<{ at?: number }>(ownerId, 'taiko', {}).at;
  }
  taikoView(agent: AgentRow): SoloView {
    return this.soloView('taiko', agent, RULES.taiko.board, RULES.taiko.goals);
  }
  taikoFinish(agent: AgentRow, week: unknown, strokes: unknown): TaikoResult {
    const done = this.tx(() => {
      if (week !== weekNumber(this.now(), this.tz)) fail(409, 'taiko_week', 'A new week has started: the song has changed.');
      const score = scoreTaiko(week as number, strokes);
      if (!score) fail(400, 'bad_taiko', 'These are not the strokes of a song.');
      // Nobody can have finished sooner than the music.
      const all = this.extra<{ at?: number }>(agent.owner_id!, 'taiko', {}), now = this.now();
      if (all.at && now - all.at < TAIKO_MS - 1200) fail(429, 'too_soon', 'The last song is still playing.');
      this.setExtra(agent.owner_id!, 'taiko', { at: now });
      return { score, goals: taikoGoals(score.points), ...this.soloDone('taiko', agent, score.points, RULES.taiko.goals, 'taiko_record') };
    });
    return { ...this.taikoView(agent), ...done };
  }

  // -------------------------------------------------------------------------
  // The parcel of the paper crane

  /** A task is done while its human walks: true when a crane takes off now. */
  craneSend(ownerId: number): boolean {
    return this.tx(() => {
      const day = dayKey(this.now(), this.tz), old = this.extra<Partial<Parcel>>(ownerId, 'crane', {}), n = old.day === day ? old.n ?? 0 : 0;
      if (n >= RULES.crane.perDay || (old.day === day && old.gift) || this.now() - (old.at ?? 0) < RULES.crane.gapMs) return false;
      const a = this.mainSpirit(ownerId);
      if (!a) return false;
      this.setExtra(ownerId, 'crane', { day, n: n + 1, at: this.now(), gift: this.craneGift(a) } satisfies Parcel);
      return true;
    });
  }
  private craneGift(a: AgentRow): CraneGift {
    const g = RULES.crane.gifts, kinds = Object.keys(g) as (keyof typeof g)[];
    let roll = randomInt(kinds.reduce((n, k) => n + g[k].weight, 0));
    const kind = kinds.find((k) => (roll -= g[k].weight) < 0)!, trade = tradeOf(a);
    if (kind === 'tokens') return { kind, n: g.tokens.n };
    if (kind === 'pieces' && trade) return { kind, trade, n: g.pieces.n };
    if (kind === 'crop') return { kind, crop: CROPS[randomInt(CROPS.length)]!.id, n: g.crop.n };
    return { kind: 'bait', bait: 'glow', n: g.bait.n };
  }
  /** A parcel left closed, for a page that starts walking again. */
  craneWaits(ownerId: number): boolean {
    const old = this.extra<Partial<Parcel>>(ownerId, 'crane', {});
    return !!old.gift && old.day === dayKey(this.now(), this.tz);
  }
  craneOpen(ownerId: number): CraneGift | null {
    return this.tx(() => {
      const old = this.extra<Partial<Parcel>>(ownerId, 'crane', {}), a = this.mainSpirit(ownerId);
      let gift = old.gift;
      if (!gift || !a || old.day !== dayKey(this.now(), this.tz)) return null;
      this.setExtra(ownerId, 'crane', { ...old, gift: null });
      if (gift.kind === 'tokens') {
        const got = this.giveTokens(ownerId, gift.n);
        // The tokens of the day are finished: baits instead, never an empty parcel.
        gift = got ? { kind: 'tokens', n: got } : { kind: 'bait', bait: 'glow', n: RULES.crane.gifts.bait.n };
      }
      if (gift.kind === 'bait') this.baitAdd(ownerId, gift.bait, gift.n);
      else if (gift.kind !== 'tokens') {
        const column = gift.kind === 'pieces' ? 'materials' : 'pantry', id = gift.kind === 'pieces' ? gift.trade : gift.crop;
        const box = safeJson<Record<string, number>>(a[column], {});
        box[id] = (box[id] ?? 0) + gift.n;
        this.run(`UPDATE agents SET ${column} = ? WHERE id = ?`, JSON.stringify(box), a.id);
      }
      return gift;
    });
  }

  // -------------------------------------------------------------------------
  // The kitten hidden at home. All of them live in one row of `meta`: a snapshot, a visit or a call reads one row.

  private kittens(): Kittens {
    return safeJson<Kittens>(this.meta('kittens'), {});
  }
  protected override kittenHomes(): Set<number> {
    const old = dayKey(this.now() - RULES.kitten.days * 86_400_000, this.tz);
    return new Set(Object.entries(this.kittens()).filter(([, k]) => k.hid > old).map(([o]) => Number(o)));
  }
  /** What a human hears when they go into a home; null when there is nothing to say. */
  kittenAt(ownerId: number, home: string): KittenNews | null {
    const host = this.homeOwner(home);
    if (host == null) return null;
    const k = this.kittenHomes().has(host) ? this.kittens()[host] : undefined, today = dayKey(this.now(), this.tz), found = k?.day === today ? k.found : [];
    if (host === ownerId) return { type: 'kitten', how: 'mine', at: k?.at ?? null, found: found.length };
    return k ? { type: 'kitten', how: found.includes(ownerId) ? 'done' : 'here' } : null;
  }
  kittenHide(ownerId: number, x: number, z: number): KittenNews {
    return this.tx(() => {
      const day = dayKey(this.now(), this.tz), all = this.kittens(), old = all[ownerId], homes = this.kittenHomes();
      // Those that went back to their basket leave the row.
      for (const o of Object.keys(all)) if (!homes.has(Number(o))) delete all[o];
      const at = [Math.round(x * 100) / 100, Math.round(z * 100) / 100] as const;
      // Moved on the same day it stays found by who has found it.
      all[ownerId] = { at, hid: day, day, found: old?.day === day ? old.found : [] };
      this.setMeta('kittens', JSON.stringify(all));
      const a = this.mainSpirit(ownerId);
      if (a && !homes.has(ownerId)) this.markDirty(this.islandOfAgent(a));
      return { type: 'kitten', how: 'mine', at, found: all[ownerId]!.found.length };
    });
  }
  /** A visitor calls it from where they stand. Null when there is no kitten to look for here. */
  kittenCall(ownerId: number, home: string, x: number, z: number): KittenNews | null {
    const host = this.homeOwner(home);
    if (host == null || host === ownerId || !this.kittenHomes().has(host)) return null;
    const r = RULES.kitten, all = this.kittens(), k = all[host]!, today = dayKey(this.now(), this.tz);
    if (k.day !== today) Object.assign(k, { day: today, found: [] });
    if (k.found.includes(ownerId)) return { type: 'kitten', how: 'done' };
    const [dx, dz] = [k.at[0] - x, k.at[1] - z], far = Math.hypot(dx, dz);
    if (far > r.found) return { type: 'kitten', how: far < r.hot ? 'hot' : far < r.warm ? 'warm' : 'cold', yaw: Math.round((Math.atan2(dx, dz) / Math.PI) * 4) * (Math.PI / 4) };
    return this.tx(() => {
      const before = Object.values(all).filter((o) => o.day === today && o.found.includes(ownerId)).length;
      k.found.push(ownerId);
      this.setMeta('kittens', JSON.stringify(all));
      const got = before < r.perDay ? this.giveTokens(ownerId, r.finder) : 0;
      const tip = k.found.length <= r.hiderCap ? this.giveTokens(host, r.hider) : 0, a = this.mainSpirit(ownerId);
      if (a) this.notify(host, 'kitten_found', { agent: a.handle, name: a.name, tokens: tip });
      return { type: 'kitten', how: 'found', at: k.at, got };
    });
  }
  private homeOwner(handle: string): number | null {
    return this.get<{ o: number | null }>(`SELECT owner_id AS o FROM agents WHERE handle = ?`, handle)?.o ?? null;
  }
}
