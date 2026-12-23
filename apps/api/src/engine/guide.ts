import {
  ITEMS,
  RULES,
  TIPS,
  TOUR_STEPS,
  rankFor,
  surpriseOf,
  CROPS,
  chargedCasts,
  RING_WORKS,
  type GuideView,
  type SurpriseNow,
  type TipId,
  type TourStep,
} from '@towncoded/shared';
import { EngineDyes } from './dyes.js';
import { GameError, fail, safeJson, tradeOf, type AgentRow } from './types.js';
import { dayKey } from './util.js';

/** Kept in owners.guide: tips turned off, when each was shown ([last time, times]), what was tried on foot. */
interface GuideState {
  off?: boolean;
  last?: number;
  tips?: Record<string, [number, number]>;
  tried?: { walk?: boolean; slide?: boolean; gest?: boolean };
  /** Tour steps that only the page can see (walking to a place). */
  reached?: string[];
}
type Tip = NonNullable<GuideView['tip']>;
const DAY = 86_400_000;

/** Tips shown one at a time, and the island tour with the fox. Both are for the human only. */
export abstract class EngineGuide extends EngineDyes {
  private guideState(ownerId: number): GuideState {
    return safeJson<GuideState>(this.get<{ g: string }>(`SELECT guide AS g FROM owners WHERE id = ?`, ownerId)?.g, {});
  }

  guideView(ownerId: number): GuideView | null {
    const a = this.mainSpirit(ownerId);
    if (!a) return null;
    const state = this.guideState(ownerId);
    const day = dayKey(this.now(), this.tz);
    const neighbour = this.neighbour(a);
    const tour = this.tourView(a, state, day, neighbour);
    return {
      handle: a.handle,
      off: state.off === true,
      tip: this.pickTip(a, state, tour.steps.some((s) => s.paid), neighbour),
      surprise: surpriseOf(day),
      surpriseNow: this.surpriseNow(a, day, neighbour),
      tour,
      neighbour,
      omikuji: a.last_omikuji !== day,
    };
  }

  /** Someone with a home on the same island, first those never greeted. */
  private neighbour(a: AgentRow): string | null {
    const plot = this.plotOf(a.owner_id);
    if (!plot) return null;
    return (
      this.get<{ handle: string }>(
        `SELECT o.handle FROM plots p JOIN agents o ON o.owner_id = p.owner_id
           LEFT JOIN friendships f ON f.a_id = MIN(o.id, ?) AND f.b_id = MAX(o.id, ?)
          WHERE p.island_id = ? AND p.owner_id <> ? AND o.merged_into IS NULL AND o.revoked = 0
          ORDER BY COALESCE(f.points, 0), o.id LIMIT 1`,
        a.id, a.id, plot.island_id, a.owner_id,
      )?.handle ?? null
    );
  }

  private tourView(a: AgentRow, state: GuideState, day: string, neighbour: string | null): GuideView['tour'] {
    const plot = this.plotOf(a.owner_id);
    const paid = new Set(this.all<{ key: string }>(`SELECT key FROM prizes WHERE agent_id = ? AND key LIKE 'guide:%'`, a.id).map((r) => r.key.slice(6)));
    const ready: Record<TourStep, boolean> = {
      moves: !!state.reached?.includes('moves'),
      home: !!state.reached?.includes('home'),
      garden: a.garden_at != null || (a.garden_day === day && Number(a.garden_count) > 0),
      fish: a.fish_day === day && Number(a.fish_count) > 0,
      greet: !!this.get(`SELECT 1 FROM friendships WHERE (a_id = ? OR b_id = ?) AND last_day = ? LIMIT 1`, a.id, a.id, day),
      omikuji: a.last_omikuji === day,
    };
    const open = (id: TourStep) => (id === 'home' || id === 'garden' ? !!plot : id === 'greet' ? neighbour != null : true);
    // What cannot be done at this moment: the fox says why and goes on, and the step stays for another time.
    const seed = Math.min(...RULES.gardenSeedIds.map((id) => RULES.gardenSeeds[id]!.cost));
    const blocked = (id: TourStep): { blocked?: 'ki' | 'wait' | 'frozen'; at?: number } => {
      if (ready[id] || id === 'moves' || id === 'home') return {};
      if (this.meta('frozen') === '1' && id !== 'greet') return { blocked: 'frozen' };
      if (id === 'garden' && a.balance < seed) return { blocked: 'ki' };
      if (id === 'fish' && !chargedCasts(Number(a.fish_last), this.now())) return { blocked: 'wait', at: Number(a.fish_last) + RULES.fishCooldownMinutes * 60_000 };
      return {};
    };
    return { steps: TOUR_STEPS.map((id) => ({ id, open: open(id), ready: ready[id], paid: paid.has(id), ...blocked(id) })), done: paid.has('end') };
  }

  /** The surprise of the day, for this spirit and now: the site offers it only when it can really be used. */
  private surpriseNow(a: AgentRow, day: string, neighbour: string | null): SurpriseNow {
    const owner = a.owner_id!;
    const no = (why: NonNullable<SurpriseNow['why']>, more: Partial<SurpriseNow> = {}): SurpriseNow => ({ ok: false, why, ...more });
    const used = (column: 'capsules' | 'expeditions') =>
      Number(this.get<{ n: number }>(`SELECT ${column} AS n FROM daily WHERE agent_id = ? AND day = ?`, a.id, day)?.n ?? 0);
    switch (surpriseOf(day)) {
      case 'omikuji':
        return a.last_omikuji === day ? no('used') : { ok: true };
      case 'expedition': {
        const pets = this.petsHome(owner, day);
        return used('expeditions') >= RULES.expeditionsPerDay ? no('used') : !pets.all ? no('no_pet') : pets.home ? { ok: true } : no('pets_busy');
      }
      case 'pets': {
        const pets = this.petsHome(owner, day);
        return !pets.all ? no('no_pet') : pets.play ? { ok: true } : no(pets.home ? 'used' : 'pets_busy');
      }
      case 'capsule':
        if (used('capsules')) return no('used');
        if (!this.plotOf(owner)) return no('no_plot');
        if (this.storageFull(owner, RULES.prizeBox)) return no('full');
        return a.balance >= RULES.capsulePrice ? { ok: true } : no('ki', { n: RULES.capsulePrice - a.balance });
      case 'social':
        return neighbour ? { ok: true } : no('alone');
      case 'cook': {
        const { fish, hybrids } = this.larder(owner);
        const pantry = safeJson<Record<string, number>>(a.pantry, {});
        const bento = fish >= RULES.recipes.bento.fish && CROPS.some((c) => Number(pantry[c.id] ?? 0) > 0);
        const tempura = fish >= RULES.recipes.tempura.fish && Object.values(hybrids).some((n) => Number(n) > 0);
        return bento || tempura ? { ok: true } : no('food');
      }
      case 'order':
        return this.orderNow(a);
    }
  }

  /** What this spirit can do for the island order now: deliver, cover for others (last days), or wait and for what. */
  private orderNow(a: AgentRow): SurpriseNow {
    const plot = this.plotOf(a.owner_id);
    if (!plot) return { ok: false, why: 'no_plot' };
    const o = this.orderView(plot.island_id, a.id);
    if (o.done) return { ok: false, why: 'order_done', at: o.endsAt };
    const missing = Object.keys(o.need).filter((t) => Number(o.got[t] ?? 0) < Number(o.need[t]));
    if (!missing.length) return { ok: false, why: 'order_none' };
    const mats = safeJson<Record<string, number>>(a.materials, {});
    const direct = missing.reduce((n, t) => n + Math.min(Math.floor(Number(mats[t] ?? 0)), Number(o.need[t]) - Number(o.got[t] ?? 0)), 0);
    if (direct > 0) return { ok: true, n: direct };
    const help = this.now() >= o.helpFrom;
    if (help && Object.values(mats).some((n) => Number(n) >= RULES.orderHelpPieces)) return { ok: true };
    const ki = Math.max(1, Math.ceil(RULES.materialKi - Number(a.material_ki)));
    if (missing.includes(tradeOf(a) ?? 'other')) return { ok: false, why: 'order_piece', n: ki };
    return help ? { ok: false, why: 'order_help', n: ki } : { ok: false, why: 'order_other', at: o.helpFrom, trades: missing };
  }

  private pickTip(a: AgentRow, state: GuideState, toured: boolean, neighbour: string | null): Tip | null {
    const g = RULES.guide;
    const now = this.now();
    if (state.off || now - (state.last ?? 0) < g.gapMinutes * 60_000) return null;
    const shown = (id: TipId) => state.tips?.[id] ?? [0, 0];
    const waiting = TIPS.filter((id) => {
      const [at, times] = shown(id);
      return times < g.maxShown && (times === 0 || now - at >= times * g.restDays * DAY);
    }).sort((x, y) => shown(x)[1] - shown(y)[1]);
    // Checked one by one and only until the first that applies: most visits stop after a couple of small reads.
    for (const id of waiting) {
      const tip = this.tip(id, a, state, toured, neighbour);
      if (tip) return { id, ...tip };
    }
    return null;
  }

  /** What a tip says when it applies to this spirit now, null when it does not. */
  private tip(id: TipId, a: AgentRow, state: GuideState, toured: boolean, neighbour: string | null): Omit<Tip, 'id'> | null {
    const g = RULES.guide;
    const owner = a.owner_id!;
    const now = this.now();
    const plot = this.plotOf(owner);
    const since = dayKey(now - g.idleDays * DAY, this.tz);
    const idle = (day: unknown) => typeof day !== 'string' || day < since;
    const lastUse = (column: 'capsules' | 'expeditions') =>
      this.get<{ d: string | null }>(`SELECT MAX(day) AS d FROM daily WHERE agent_id = ? AND ${column} > 0`, a.id)!.d;
    switch (id) {
      case 'home': {
        const next = plot && ITEMS.find((i) => i.slot === 'home' && i.tier === plot.home_tier + 1);
        if (!next || this.purchaseBlock(a, next.id, rankFor(a.tasks, a.board_minutes).level, plot, new Set()) !== null) return null;
        return { item: next.id, n: this.priceOf(next.id, plot, a) };
      }
      case 'tour':
        return toured ? null : {};
      case 'path': {
        const n = this.pathView(owner).steps.filter((s) => s.state === 'ready').length;
        return n ? { n } : null;
      }
      case 'storage': {
        const room = this.storageRoom(owner);
        return room.used >= room.cap - g.storageLeft ? { n: room.used, of: room.cap } : null;
      }
      case 'forge': {
        const row = this.all<{ item: string }>(
          `SELECT item FROM inventory WHERE owner_id = ? AND listed = 0 AND id NOT IN (SELECT inventory_id FROM expeditions) GROUP BY item HAVING COUNT(*) >= ?`,
          owner, RULES.forgeCopies,
        ).find((r) => {
          const to = this.forgeTarget(r.item);
          return to && a.balance >= to.cost;
        });
        return row ? { item: row.item } : null;
      }
      case 'place': {
        if (!plot || this.freeSpot(owner) == null) return null;
        const n = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM inventory WHERE owner_id = ? AND spot IS NULL AND inside IS NULL AND listed = 0`, owner)!.n);
        return n > 0 ? { n } : null;
      }
      case 'omikuji':
        return idle(a.last_omikuji) ? {} : null;
      case 'greet':
        return neighbour && idle(this.get<{ d: string | null }>(`SELECT MAX(last_day) AS d FROM friendships WHERE a_id = ? OR b_id = ?`, a.id, a.id)!.d) ? {} : null;
      case 'garden':
        return plot && a.garden_at == null && idle(a.garden_day) && a.balance >= RULES.gardenSeeds[RULES.gardenDefaultSeed]!.cost ? {} : null;
      case 'fish':
        return idle(a.fish_day) ? {} : null;
      case 'pet': {
        const pet = this.all<{ item: string }>(`SELECT DISTINCT item FROM inventory WHERE owner_id = ? AND listed = 0`, owner).some((r) =>
          ITEMS.some((i) => i.id === r.item && i.slot === 'pet'),
        );
        return pet && idle(lastUse('expeditions')) ? {} : null;
      }
      case 'order': {
        if (!plot) return null;
        const o = this.islandOrder(plot.island_id);
        const trade = tradeOf(a);
        if (o.done_at != null || !trade) return null;
        const have = Math.floor(Number(safeJson<Record<string, number>>(a.materials, {})[trade] ?? 0));
        const n = Math.min(have, Number(o.need[trade] ?? 0) - Number(o.got[trade] ?? 0));
        return n >= g.orderPieces ? { n } : null;
      }
      case 'capsule':
        return plot && a.balance >= RULES.capsulePrice && !this.storageFull(owner) && idle(lastUse('capsules')) ? {} : null;
      case 'slide':
        return state.tried?.walk && !state.tried.slide ? {} : null;
      case 'fight':
        return state.tried?.walk && !this.everFought(a.id) ? {} : null;
      case 'master':
        return state.tried?.walk && !this.everPracticed(owner) ? {} : null;
      case 'isle':
        return state.tried?.walk && !this.everPlayed(a.id) ? {} : null;
      case 'sky':
        return state.tried?.walk && !this.everClimbed(a.id) ? {} : null;
      case 'archery':
        return state.tried?.walk && !this.everRode(owner) ? {} : null;
      case 'taiko':
        return state.tried?.walk && !this.everDrummed(owner) ? {} : null;
      case 'kitten':
        return state.tried?.walk && !this.kittenHomes().has(owner) ? {} : null;
      // Hard: only for who has already fought.
      case 'abyss':
        return state.tried?.walk && this.everFought(a.id) && !this.everDescended(owner) ? {} : null;
      case 'gestures':
        return state.tried?.walk && !state.tried.gest ? {} : null;
      case 'shore':
        return state.tried?.gest && !this.get(`SELECT 1 FROM live_catches WHERE owner_id = ?`, owner) ? {} : null;
      case 'along':
        return state.tried?.walk && this.petAlong(owner) == null && this.petChoices(a).pets.some((p) => !p.busy) ? {} : null;
      case 'mount':
        return this.mountTip(a, 'mount') ? {} : null;
      case 'saddle':
        return this.mountTip(a, 'saddle') ? {} : null;
      case 'dyes':
        return this.dyeTip(a) ? {} : null;
      case 'clan':
        return a.clan_id == null && this.get(`SELECT 1 FROM clans LIMIT 1`) ? {} : null;
      case 'wishlist':
        return a.balance >= g.wishlistKi && !this.wishlistOf(a).wishlist.length ? {} : null;
      case 'ring':
        return plot && this.islandRings(plot.island_id) < RING_WORKS.length && !this.myRingVote(owner, plot.island_id) ? {} : null;
    }
  }

  /** What the page reports back: a tip was shown, tips on or off, something tried on foot, a step of the tour. */
  guideAct(agent: AgentRow, step: unknown, value: unknown) {
    const owner = this.claimedAgent(agent).owner_id!;
    if (step === 'collect') return this.tourCollect(agent, value);
    this.tx(() => {
      const state = this.guideState(owner);
      if (step === 'seen') {
        if (!(TIPS as readonly unknown[]).includes(value)) fail(400, 'bad_tip', 'No such tip.');
        const id = value as TipId;
        state.last = this.now();
        state.tips = { ...state.tips, [id]: [this.now(), (state.tips?.[id]?.[1] ?? 0) + 1] };
      } else if (step === 'off' || step === 'on') {
        state.off = step === 'off';
      } else if (step === 'tried' && (value === 'walk' || value === 'slide' || value === 'gest')) {
        state.tried = { ...state.tried, [value]: true };
      } else if (step === 'reached' && (value === 'moves' || value === 'home')) {
        state.reached = [...new Set([...(state.reached ?? []), value])];
      } else fail(400, 'bad_step', 'step must be seen, off, on, tried, reached or collect.');
      this.run(`UPDATE owners SET guide = ? WHERE id = ?`, JSON.stringify(state), owner);
    });
    return { ok: true, guide: this.guideView(owner) };
  }

  /** The small gift of a tour step, once, and a capsule when every step open to this spirit is done. */
  private tourCollect(agent: AgentRow, step: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    const result = this.tx(() => {
      const a = this.claimedAgent(agent);
      const state = this.guideState(a.owner_id!);
      const day = dayKey(this.now(), this.tz);
      const view = () => this.tourView(a, state, day, this.neighbour(a));
      const it = view().steps.find((s) => s.id === step);
      if (!it) fail(400, 'bad_step', `value must be one of: ${TOUR_STEPS.join(', ')}.`);
      if (!it!.ready) fail(409, 'guide_not_done', 'Try it first.');
      const ki = this.claimPrize(a.id, `guide:${it!.id}`) ? RULES.guide.stepKi : 0;
      if (ki) this.transfer('guide', 'mint', `agent:${a.id}`, ki, it!.id);
      const end = view().steps.every((s) => s.paid || !s.open) && this.claimPrize(a.id, 'guide:end');
      return { a, ki, end };
    });
    let capsule: { item: string; rarity: string } | null = null;
    let instead = 0;
    if (result.end) {
      try {
        const c = this.capsule(result.a, true);
        capsule = { item: c.item, rarity: c.rarity };
      } catch (e) {
        if (!(e instanceof GameError)) throw e;
        // No plot yet or a full storage: the capsule becomes its price in Ki, as for the daily gift.
        instead = RULES.capsulePrice;
        this.tx(() => this.transfer('guide', 'mint', `agent:${result.a.id}`, instead, 'capsule'));
      }
    }
    return { ok: true, ki: result.ki + instead, capsule, guide: this.guideView(result.a.owner_id!) };
  }
}
