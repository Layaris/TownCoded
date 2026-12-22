import { RING_THEMES, RING_WORKS, chanceTheme, isRingTheme, winningTheme, type IslandView, type RingTheme } from '@towncoded/shared';
import { EngineVillage } from './village.js';
import { fail, safeJson, type AgentRow } from './types.js';

/**
 * The vote for the character of the next ring of land. One row per human, always about the next ring of the island
 * where they live: rows are removed when that ring is born. Their order is the order of the votes, for the ties.
 */
export abstract class EngineRings extends EngineVillage {
  /** Votes of the people who live there now, oldest first. */
  private ringBallots(island: number): RingTheme[] {
    return this.all<{ theme: RingTheme }>(
      `SELECT v.theme FROM ring_votes v JOIN plots p ON p.owner_id = v.owner_id AND p.island_id = v.island_id WHERE v.island_id = ? ORDER BY v.id`,
      island,
    ).map((r) => r.theme);
  }

  /** The themes of the rings an island has (null: born before the votes) and the vote for the next one. */
  protected ringViews(island: number, rings: number): Pick<IslandView, 'ringThemes' | 'ringVote'> {
    const saved = rings ? safeJson<unknown[]>(this.get<{ t: string }>(`SELECT ring_themes AS t FROM islands WHERE id = ?`, island)?.t, []) : [];
    const votes = Object.fromEntries(RING_THEMES.map((t) => [t, 0])) as Record<RingTheme, number>;
    if (rings < RING_WORKS.length) for (const t of this.ringBallots(island)) votes[t] += 1;
    return {
      ringThemes: Array.from({ length: rings }, (_, i) => (isRingTheme(saved[i]) ? saved[i] : null)),
      ringVote: rings < RING_WORKS.length ? { ring: rings + 1, votes } : null,
    };
  }

  /** The theme this human voted for the next ring of their island. */
  protected myRingVote(owner: number, island: number): RingTheme | null {
    return this.get<{ theme: RingTheme }>(`SELECT theme FROM ring_votes WHERE owner_id = ? AND island_id = ?`, owner, island)?.theme ?? null;
  }

  ringTheme(agent: AgentRow, theme: unknown) {
    if (!isRingTheme(theme)) return fail(400, 'bad_theme', `theme must be one of: ${RING_THEMES.join(', ')}.`);
    return this.tx(() => {
      const owner = this.get<{ o: number | null }>(`SELECT owner_id AS o FROM agents WHERE id = ?`, agent.id)?.o ?? null;
      const plot = this.plotOf(owner);
      if (owner == null || !plot) return fail(403, 'no_plot', 'Only residents with a plot can vote.');
      const island = plot.island_id;
      const rings = this.islandRings(island);
      if (rings >= RING_WORKS.length) return fail(409, 'no_ring_vote', 'This island has all its rings of land.');
      // The same vote again keeps its place in the line; a new one goes last.
      if (this.myRingVote(owner, island) !== theme) {
        this.run(`DELETE FROM ring_votes WHERE owner_id = ?`, owner);
        this.run(`INSERT INTO ring_votes (island_id, owner_id, theme) VALUES (?, ?, ?)`, island, owner, theme);
        this.markDirty(island);
      }
      return { ok: true, mine: theme, ...this.ringViews(island, rings).ringVote! };
    });
  }

  /** A ring of land was just built (`ring` counts from 1): its theme is fixed and the vote for the next one starts. */
  protected fixRingTheme(island: number, ring: number): RingTheme {
    const theme = winningTheme(this.ringBallots(island)) ?? chanceTheme(island, ring);
    const themes = [...this.ringViews(island, ring - 1).ringThemes!, theme];
    this.run(`UPDATE islands SET ring_themes = ? WHERE id = ?`, JSON.stringify(themes), island);
    this.run(`DELETE FROM ring_votes WHERE island_id = ?`, island);
    return theme;
  }
}
