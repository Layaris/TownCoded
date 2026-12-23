import {
  BAITS, ITEM_BY_ID, RULES, SKY_FISH, SKY_FISH_BY_ID, isBait, skyFishNow, treasureSpot,
  type AnglingNews, type AnglingView, type Bait, type BaitBox, type PlotView, type SkyFish, type TreasureNews, type TreasureView,
} from '@towncoded/shared';
import { EngineMounts } from './mounts.js';
import { fail, safeJson, type AgentRow } from './types.js';
import { dayKey, randomInt } from './util.js';

/** What a completed table of the live fish gives, once. */
const TROPHY = 'gyotaku_board';

/** What a spirit finds outdoors on foot: the live fishing with its baits, the treasure of the day, the pet that comes along. */
export abstract class EngineShore extends EngineMounts {
  protected abstract fishMoment(): { night: boolean };
  protected abstract luckyMoment(islandId: number): boolean;
  protected abstract findRoll(a: AgentRow, kind: 'work' | 'fish' | 'garden' | 'live', islandId: number, lucky: boolean): void;

  // -------------------------------------------------------------------------
  // Tokens, inside the cap of the day

  protected tokenGive(ownerId: number, n: number): number {
    const t = this.tokensOf(ownerId);
    const got = Math.max(0, Math.min(n, t.cap - t.today));
    if (got) this.run(`UPDATE owners SET tokens = tokens + ?, tokens_day = ?, tokens_today = ? WHERE id = ?`, got, dayKey(this.now(), this.tz), t.today + got, ownerId);
    return got;
  }

  // -------------------------------------------------------------------------
  // Baits and the live fish

  baitsOf(ownerId: number): BaitBox {
    const kept = safeJson<Partial<BaitBox>>(this.get<{ b: string }>(`SELECT baits AS b FROM owners WHERE id = ?`, ownerId)?.b ?? '{}', {});
    return Object.fromEntries(BAITS.map((b) => [b, Number(kept[b] ?? 0)])) as BaitBox;
  }
  protected baitAdd(ownerId: number, bait: Bait, n: number): BaitBox {
    const box = this.baitsOf(ownerId);
    box[bait] = Math.max(0, Math.min(RULES.angling.maxBaits, box[bait] + n));
    this.run(`UPDATE owners SET baits = ? WHERE id = ?`, JSON.stringify(box), ownerId);
    return box;
  }

  /** Baits are bought in Ki, which burn. */
  baitBuy(agent: AgentRow, bait: unknown, n: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    if (!isBait(bait)) return fail(400, 'bad_bait', `bait must be one of: ${BAITS.join(', ')}.`);
    if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > RULES.angling.buyAtOnce) return fail(400, 'bad_count', `From 1 to ${RULES.angling.buyAtOnce} at a time.`);
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!;
      if (this.baitsOf(a.owner_id!)[bait] + (n as number) > RULES.angling.maxBaits) fail(409, 'bait_full', `At most ${RULES.angling.maxBaits} of each.`);
      this.transfer('bait', `agent:${a.id}`, 'burn', RULES.angling.baits[bait]!.price * (n as number), `${n} ${bait}`);
      this.baitAdd(a.owner_id!, bait, n as number);
      return this.anglingView(a);
    });
  }

  /** What takes the bait now. The bait is gone, whatever happens to the fish. Null when there was none left. */
  bite(ownerId: number, bait: Bait): SkyFish | null {
    return this.tx(() => {
      if (this.baitsOf(ownerId)[bait] < 1) return null;
      this.baitAdd(ownerId, bait, -1);
      const weights = RULES.angling.baits[bait]!.weights;
      let roll = randomInt(weights.reduce((t, w) => t + w, 0));
      let tier = 0;
      while (roll >= weights[tier]!) roll -= weights[tier++]!;
      const pool = skyFishNow(tier, this.fishMoment().night);
      return pool[randomInt(pool.length)]!;
    });
  }

  /** The fish is out of the water: tokens, the table, the record of the island, and the luck of finding something with it. */
  landLive(ownerId: number, species: string, size: number): Extract<AnglingNews, { type: 'caught' }> | null {
    const a = this.mainSpirit(ownerId);
    const fish = SKY_FISH_BY_ID.get(species);
    if (!a || !fish) return null;
    return this.tx(() => {
      const island = this.islandOfAgent(a);
      const old = this.get<{ best: number }>(`SELECT best FROM live_catches WHERE owner_id = ? AND species = ?`, ownerId, species);
      const top = this.topCatch(island, species);
      this.run(
        `INSERT INTO live_catches (owner_id, species, n, best, at) VALUES (?, ?, 1, ?, ?)
         ON CONFLICT (owner_id, species) DO UPDATE SET n = n + 1, at = CASE WHEN excluded.best > best THEN excluded.at ELSE at END, best = MAX(best, excluded.best)`,
        ownerId, species, size, this.now(),
      );
      const tokens = this.tokenGive(ownerId, RULES.angling.tokens[fish.tier]! + (old ? 0 : RULES.angling.fresh));
      if (fish.tier === 3) this.event(island, 'live_catch', a.id, { fish: species, size });
      const kinds = Number(this.get<{ n: number }>(`SELECT COUNT(*) AS n FROM live_catches WHERE owner_id = ?`, ownerId)!.n);
      const trophy = !old && kinds === SKY_FISH.length && !this.get(`SELECT 1 FROM inventory WHERE owner_id = ? AND item = ?`, ownerId, TROPHY);
      if (trophy) {
        // Even with a full storage: a prize of a whole collection is never lost.
        this.run(`INSERT INTO inventory (item, owner_id, spot, acquired_at) VALUES (?, ?, ?, ?)`, TROPHY, ownerId, this.freeSpot(ownerId), this.now());
        this.award(a.id, 'sky_angler', island);
        this.markDirty(island);
      }
      this.findRoll(a, 'live', island, this.luckyMoment(island));
      return { type: 'caught', fish: species, size, tokens, fresh: !old, best: size > (old?.best ?? 0), record: size > (top?.size ?? 0), trophy, baits: this.baitsOf(ownerId) };
    });
  }

  private topCatch(island: number, species: string) {
    return this.get<{ handle: string; name: string; size: number }>(
      `SELECT a.handle, a.name, c.best AS size FROM live_catches c JOIN plots p ON p.owner_id = c.owner_id JOIN agents a ON a.owner_id = c.owner_id
        WHERE p.island_id = ? AND c.species = ? AND a.merged_into IS NULL AND a.revoked = 0 ORDER BY c.best DESC, c.at LIMIT 1`,
      island, species,
    ) ?? null;
  }
  anglingView(agent: AgentRow): AnglingView {
    const island = this.islandOfAgent(agent);
    const mine = new Map(this.all<{ species: string; n: number; best: number }>(`SELECT species, n, best FROM live_catches WHERE owner_id = ?`, agent.owner_id).map((r) => [r.species, r]));
    return {
      baits: this.baitsOf(agent.owner_id!),
      ki: Number(this.get<{ b: number }>(`SELECT balance AS b FROM agents WHERE id = ?`, agent.id)!.b),
      fish: SKY_FISH.map((f) => ({ id: f.id, n: Number(mine.get(f.id)?.n ?? 0), best: Number(mine.get(f.id)?.best ?? 0), top: this.topCatch(island, f.id) })),
      tokens: this.tokensOf(agent.owner_id!),
    };
  }

  // -------------------------------------------------------------------------
  // The treasure of the day

  private readonly spots = new Map<number, { day: string; at: ReturnType<typeof treasureSpot> }>();
  private treasureAt(island: number) {
    const day = dayKey(this.now(), this.tz);
    const known = this.spots.get(island);
    if (known?.day === day) return known.at;
    const homes = this.all<{ slot: number }>(`SELECT slot FROM plots WHERE island_id = ?`, island).map((p) => Number(p.slot));
    const at = treasureSpot(this.privateHash('treasure', `${island}:${day}`), island, this.islandRings(island), homes);
    this.spots.set(island, { day, at });
    return at;
  }
  private treasureFound(ownerId: number): boolean {
    return this.get<{ d: string | null }>(`SELECT treasure_day AS d FROM owners WHERE id = ?`, ownerId)?.d === dayKey(this.now(), this.tz);
  }
  private treasureFirst(island: number): string | null {
    const kept = safeJson<{ day: string; by: string } | null>(this.meta(`treasure:${island}`), null);
    return kept?.day === dayKey(this.now(), this.tz) ? kept.by : null;
  }
  treasureView(agent: AgentRow): TreasureView {
    const island = this.islandOfAgent(agent);
    const by = this.treasureFirst(island);
    const first = by ? this.get<{ handle: string; name: string }>(`SELECT handle, name FROM agents WHERE handle = ?`, by) : null;
    return { clue: this.treasureAt(island).clue, found: this.treasureFound(agent.owner_id!), first: first ?? null };
  }

  /** Digs here. `at`: where the chest comes out, when it does. */
  dig(ownerId: number, x: number, z: number): { news: Extract<TreasureNews, { type: 'dug' }>; at: [number, number] | null } | null {
    const a = this.mainSpirit(ownerId);
    if (!a) return null;
    const r = RULES.treasure;
    return this.tx(() => {
      const island = this.islandOfAgent(a);
      const spot = this.treasureAt(island);
      const far = Math.hypot(spot.x - x, spot.z - z);
      const said = (how: 'hot' | 'warm' | 'cold' | 'done') => ({ news: { type: 'dug' as const, how, clue: spot.clue }, at: null });
      if (this.treasureFound(ownerId)) return said('done');
      if (far > (this.petAlong(ownerId) ? r.pet : r.found)) return said(far <= r.hot ? 'hot' : far <= r.warm ? 'warm' : 'cold');
      const day = dayKey(this.now(), this.tz);
      const first = !this.treasureFirst(island);
      const bait = first ? r.firstBait : r.bait;
      this.run(`UPDATE owners SET treasure_day = ? WHERE id = ?`, day, ownerId);
      if (first) {
        this.setMeta(`treasure:${island}`, JSON.stringify({ day, by: a.handle }));
        this.event(island, 'treasure', a.id, {});
      }
      this.baitAdd(ownerId, bait, 1);
      const tokens = this.tokenGive(ownerId, first ? r.first : r.tokens);
      return { news: { type: 'dug' as const, how: 'found' as const, clue: spot.clue, tokens, bait, first }, at: [spot.x, spot.z] as [number, number] };
    });
  }

  /** The way to the treasure for a pet that follows, when it is close enough to smell it. */
  sniff(ownerId: number, island: number, x: number, z: number): { yaw: number; near: boolean } | null {
    const spot = this.treasureAt(island);
    const far = Math.hypot(spot.x - x, spot.z - z);
    if (far > RULES.treasure.smell || this.treasureFound(ownerId) || !this.petAlong(ownerId)) return null;
    return { yaw: Math.round(Math.atan2(spot.x - x, spot.z - z) * 100) / 100, near: far <= RULES.treasure.pet };
  }

  // -------------------------------------------------------------------------
  // The pet that comes along

  /** Its place in the inventory, if it is still at home: sold, listed or away, nobody follows. */
  protected petAlong(ownerId: number): number | null {
    const row = this.get<{ id: number }>(
      `SELECT i.id FROM owners o JOIN inventory i ON i.id = o.follow_pet AND i.owner_id = o.id
        WHERE o.id = ? AND i.listed = 0 AND NOT EXISTS (SELECT 1 FROM expeditions e WHERE e.inventory_id = i.id)`,
      ownerId,
    );
    return row ? Number(row.id) : null;
  }
  /** How the pages draw it, and its place in the garden, left empty while it is out. */
  protected petBeside(row: { id: number; item: string; acquired_at: number; story: string | null; spot: number | null; away: number; listed: number } | undefined, owner: number): PlotView['along'] {
    if (!row || Number(row.away) || Number(row.listed)) return undefined;
    return { item: row.item, spot: row.spot == null ? null : Number(row.spot), age: Math.floor((this.now() - Number(row.acquired_at)) / 86_400_000), pet: this.petLook(row, owner) };
  }
  /** Chooses which pet follows the spirit on foot; null: nobody. */
  petFollow(agent: AgentRow, inventory: unknown) {
    return this.tx(() => {
      const owner = agent.owner_id!;
      const id = inventory == null ? null : Number(String(inventory).replace(/^inv_/, ''));
      if (id != null) {
        const row = Number.isSafeInteger(id) ? this.get<{ item: string; listed: number; away: number }>(
          `SELECT i.item, i.listed, EXISTS (SELECT 1 FROM expeditions e WHERE e.inventory_id = i.id) AS away FROM inventory i WHERE i.id = ? AND i.owner_id = ?`, id, owner) : undefined;
        if (!row || ITEM_BY_ID.get(row.item)?.slot !== 'pet') fail(404, 'pet_not_found', 'No such pet.');
        if (row!.listed || row!.away) fail(409, 'pet_busy', 'This pet is listed or away.');
      }
      this.run(`UPDATE owners SET follow_pet = ? WHERE id = ?`, id, owner);
      this.markDirty(this.islandOfAgent(agent));
      return this.petChoices(agent);
    });
  }
  petChoices(agent: AgentRow): { along: number | null; pets: { id: number; item: string; busy: boolean }[] } {
    const pets = this.all<{ id: number; item: string; busy: number }>(
      `SELECT i.id, i.item, (i.listed = 1 OR EXISTS (SELECT 1 FROM expeditions e WHERE e.inventory_id = i.id)) AS busy FROM inventory i WHERE i.owner_id = ? ORDER BY i.id`,
      agent.owner_id,
    ).filter((r) => ITEM_BY_ID.get(r.item)?.slot === 'pet');
    return { along: this.petAlong(agent.owner_id!), pets: pets.map((p) => ({ id: Number(p.id), item: p.item, busy: !!Number(p.busy) })) };
  }
}
