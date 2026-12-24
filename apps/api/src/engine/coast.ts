import { RELICS, type Relic, REALMS, makeMap, replay, type Realm, type VoyageView } from '@towncoded/shared';
import { CROPS, HYBRIDS, RULES, cultivar, type CoastView, type Hybrid, type Larder, type Recipe } from '@towncoded/shared';
import { EngineCore } from './core.js';
import { fail, safeJson, type AgentRow } from './types.js';
import { dayKey, randomInt, nextDayStart, weekNumber, weekStartAfter } from './util.js';

// Typical mass (g) and length (mm). Independent of the fixed clan tournament points.
const sizes: Record<string, [number, number]> = {
  ebi: [15, 75], medaka: [2, 35], sawagani: [45, 55], carp: [3200, 510],
  namazu: [2600, 600], yamame: [320, 270], koi: [5600, 680], kame: [7500, 410],
  dragon_koi: [18000, 1150], wakasagi: [12, 100], ayu: [110, 195], kajika: [85, 145],
  iwana: [420, 290], amago: [270, 255], sakura_masu: [2400, 515], hotaru_ika: [18, 78],
};

export abstract class EngineCoast extends EngineCore {
  protected abstract claimedAgent(agent: AgentRow): AgentRow;
  protected abstract islandOfAgent(agent: AgentRow): number;

  protected larder(owner: number): Larder {
    const stored = this.get<{ state: string }>('SELECT state FROM coast WHERE owner_id = ?', owner);
    return stored ? JSON.parse(stored.state) as Larder : {
      records: {}, fish: 0, portions: 0, growing: null, hybrids: {}, varieties: [], dishes: {},
    };
  }

  protected saveLarder(owner: number, state: Larder) {
    this.run(`INSERT INTO coast (owner_id, state) VALUES (?, ?)
      ON CONFLICT(owner_id) DO UPDATE SET state = excluded.state`, owner, JSON.stringify(state));
  }

  protected landed(a: AgentRow, island: number, species: string) {
    const owner = a.owner_id!;
    const state = this.larder(owner);
    const [weight, length] = sizes[species] ?? [200, 200];
    const factor = (70 + randomInt(65)) / 100;
    const grams = Math.max(1, Math.round(weight * factor ** 3 * (90 + randomInt(21)) / 100));
    const mm = Math.round(length * factor);
    const caught = this.now();
    const personal = grams > (state.records[species]?.grams ?? 0);
    if (personal) state.records[species] = { grams, mm, caught };
    state.fish++;
    this.saveLarder(owner, state);
    const record = this.run(`INSERT INTO marine_cases (island, species, first_agent, discovered, best_agent, grams, mm, caught)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(island, species) DO UPDATE SET
      best_agent = excluded.best_agent, grams = excluded.grams, mm = excluded.mm, caught = excluded.caught
      WHERE excluded.grams > marine_cases.grams`, island, species, a.id, caught, a.id, grams, mm, caught) > 0;
    this.run(`INSERT INTO island_net (island, owner_id, day, fish) VALUES (?, ?, ?, 1)
      ON CONFLICT(island, owner_id) DO UPDATE SET day = excluded.day,
      fish = CASE WHEN island_net.day = excluded.day THEN island_net.fish + 1 ELSE 1 END`,
      island, owner, dayKey(caught, this.tz));
    return { grams, mm, personal, record };
  }

  private net(island: number, owner: number) {
    const { fish, owners, mine } = this.get<{ fish: number; owners: number; mine: number }>(
      `SELECT COALESCE(SUM(fish), 0) AS fish, COUNT(*) AS owners,
        COALESCE(MAX(CASE WHEN owner_id = ? THEN fish END), 0) AS mine
        FROM island_net WHERE island = ? AND day = ?`, owner, island, dayKey(this.now(), this.tz))!;
    return { fish, owners, mine, complete: fish >= RULES.islandNet.fish && owners >= RULES.islandNet.owners };
  }

  private routes(): VoyageView['routes'] {
    const now = this.now();
    const week = { seed: weekNumber(now, this.tz), until: weekStartAfter(now, 1, this.tz) };
    const day = dayKey(now, this.tz);
    const midnight = Date.parse(day + 'T00:00:00Z');
    return { sea: week, cave: week, dream: { seed: Math.floor(midnight / 86_400_000), until: nextDayStart(now, this.tz) } };
  }

  /** Replay on submission. No server writes while exploring, and only one discovery per route and period. */
  voyage(agent: AgentRow, realm: unknown, seed: unknown, path: unknown) {
    if (!REALMS.includes(realm as Realm) || !Array.isArray(path)) fail(400, 'bad_voyage', 'Unknown journey.');
    const key = realm as Realm;
    if (seed !== this.routes()[key].seed) fail(409, 'old_route', 'The map has changed.');
    const map = makeMap(key, Number(seed));
    if (!replay(map, path)?.complete) fail(400, 'bad_voyage', 'Complete the route before claiming a relic.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const state = this.larder(a.owner_id!);
      const voyages = state.voyages ??= { best: {}, finds: {} };
      const previous = voyages.best[key];
      const first = previous?.seed !== seed;
      if (first) {
        const prior = voyages.finds[map.relic];
        voyages.finds[map.relic] = { at: prior?.at ?? this.now(), count: (prior?.count ?? 0) + 1 };
      }
      if (first || previous == null || previous.moves > path.length) {
        voyages.best[key] = { seed: Number(seed), moves: path.length };
        this.saveLarder(a.owner_id!, state);
      }
      return { ok: true, first, relic: map.relic, best: voyages.best[key]!.moves };
    });
  }

  /** Newest first, put in order here (SQLite counts every row twice when it sorts them), and each spirit read once. */
  private museum(island: number): Pick<CoastView, 'relics' | 'museum'> {
    return this.still(`museum:${island}`, () => {
      const relics = this.all<{ relic: Relic; donor: number; at: number }>('SELECT relic, donor, at FROM relic_cases WHERE island = ?', island);
      const cases = this.all<{ species: string; discovered: number; grams: number; mm: number; caught: number; first_agent: number; best_agent: number }>(
        'SELECT species, discovered, grams, mm, caught, first_agent, best_agent FROM marine_cases WHERE island = ?', island);
      const names = this.namesOf([...relics.map((r) => r.donor), ...cases.flatMap((c) => [c.first_agent, c.best_agent])]);
      return {
        relics: relics.filter((r) => names.has(r.donor)).sort((x, y) => y.at - x.at).map((r) => ({ relic: r.relic, donor: names.get(r.donor)!.handle, at: r.at })),
        museum: cases.filter((c) => names.has(c.first_agent) && names.has(c.best_agent))
          .sort((x, y) => y.discovered - x.discovered || (x.species < y.species ? -1 : 1))
          .map(({ first_agent, best_agent, ...c }) => ({ ...c, first: names.get(first_agent)!.handle, best: names.get(best_agent)!.handle })),
      };
    });
  }

  protected coastView(a: AgentRow): CoastView {
    const island = this.islandOfAgent(a);
    const state = this.larder(a.owner_id!);
    return {
      ...state,
      voyages: { ...state.voyages ?? { best: {}, finds: {} }, routes: this.routes() },
      net: this.net(island, a.owner_id!),
      ...this.museum(island),
    };
  }

  /** Only in the expedition transaction, in place of one crop. */
  protected useRation(owner: number) {
    const state = this.larder(owner);
    if (!state.portions) return false;
    state.portions--;
    this.saveLarder(owner, state);
    return true;
  }

  coastAction(agent: AgentRow, step: unknown, first: unknown, second: unknown) {
    if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const owner = a.owner_id!;
      const state = this.larder(owner);
      const pantry = safeJson<Record<string, number>>(a.pantry, {});
      const take = (id: unknown) => {
        if (typeof id !== 'string' || !CROPS.some(c => c.id === id) || !pantry[id]) fail(409, 'need_crop', 'Pick an available crop.');
        if (--pantry[id]! === 0) delete pantry[id];
      };
      if (step === 'donate') {
        const relic = first as Relic;
        if (!Object.values(RELICS).flat().includes(relic) || !state.voyages?.finds[relic]) fail(409, 'missing_relic', 'Discover the relic first.');
        const island = this.islandOfAgent(a);
        if (!this.run('INSERT OR IGNORE INTO relic_cases (island,relic,donor,at) VALUES (?,?,?,?)', island, relic, a.id, this.now()))
          fail(409, 'already_donated', 'This relic is already in the museum.');
        return { ok: true, portions: state.portions, growing: state.growing };
      }
      if (step === 'cross') {
        if (state.growing) fail(409, 'greenhouse_busy', 'Harvest your greenhouse first.');
        if (typeof first !== 'string' || typeof second !== 'string') fail(400, 'bad_cross', 'Choose two different crops.');
        const hybrid = cultivar(first, second);
        if (!hybrid) fail(400, 'bad_cross', 'Choose two different crops.');
        take(first);
        take(second);
        state.growing = { first, second, hybrid, readyAt: this.now() + RULES.greenhouseHours * 3_600_000 };
      } else if (step === 'pick') {
        const pot = state.growing;
        if (!pot || pot.readyAt > this.now()) fail(409, 'not_ripe', 'No ripe hybrid yet.');
        state.hybrids[pot.hybrid] = (state.hybrids[pot.hybrid] ?? 0) + 1;
        if (!state.varieties.includes(pot.hybrid)) state.varieties.push(pot.hybrid);
        state.growing = null;
      } else if (step === 'cook') {
        if (typeof first !== 'string' || !Object.hasOwn(RULES.recipes, first)) fail(400, 'bad_recipe', 'Unknown recipe.');
        const id = first as Recipe;
        const recipe = RULES.recipes[id];
        if (id === 'matsuri') {
          const net = this.net(this.islandOfAgent(a), owner);
          if (!net.complete || !net.mine) fail(409, 'need_net', 'Contribute to a completed island net today.');
        }
        if (state.fish < recipe.fish) fail(409, 'need_fish', 'Catch more fish first.');
        if (recipe.crops) take(second);
        if (recipe.hybrid) {
          const key = second as Hybrid;
          if (!HYBRIDS.includes(key) || !state.hybrids[key]) fail(409, 'need_hybrid', 'Choose a harvested hybrid.');
          state.hybrids[key]!--;
        }
        state.fish -= recipe.fish;
        state.portions += recipe.portions * this.surprise('cook');
        state.dishes[id] = (state.dishes[id] ?? 0) + 1;
      } else fail(400, 'bad_step', 'Choose cross, pick or cook.');
      this.run('UPDATE agents SET pantry = ? WHERE id = ?', JSON.stringify(pantry), a.id);
      this.saveLarder(owner, state);
      return { ok: true, portions: state.portions, growing: state.growing };
    });
  }
}
