import { RULES, usableOf, type ArcadeView } from '@towncoded/shared';
import { EngineIsle } from './isle.js';
import { fail, safeJson, type AgentRow } from './types.js';
import { dayKey } from './util.js';

/** The records of the day on the arcade cabinets of an island, by the place they stand in. No prize: only the name on the screen. */
interface ArcadeDay {
  day: string;
  best: Record<string, { by: string; score: number }>;
}

/** Company on foot: greetings with a high five, who should hear that a friend is walking, the records of the cabinets. */
export abstract class EngineCompany extends EngineIsle {
  protected abstract befriend(aId: number, bId: number, points: number, oncePerDay?: boolean): boolean;
  protected abstract questEvent(agentId: number, field: 'contribute' | 'greet' | 'market' | 'visit' | 'capsule', by: number, islandId: number | null): void;

  /** Two spirits clapped hands: the first time in a day it is a greeting for both. */
  highFive(aOwner: number, bOwner: number): boolean {
    const a = this.mainSpirit(aOwner), b = this.mainSpirit(bOwner);
    if (!a || !b || aOwner === bOwner) return false;
    return this.tx(() => {
      if (!this.befriend(a.id, b.id, RULES.together.fivePoints * this.surprise('social'), true)) return false;
      for (const s of [a, b]) this.questEvent(s.id, 'greet', 1, this.islandOfAgent(s));
      return true;
    });
  }

  /** The humans of this island who follow this spirit or are its friends. */
  friendsOf(ownerId: number, island: number): number[] {
    const a = this.mainSpirit(ownerId);
    if (!a) return [];
    return this.all<{ id: number }>(
      `SELECT DISTINCT b.owner_id AS id FROM plots p JOIN agents b ON b.owner_id = p.owner_id
       WHERE p.island_id = ? AND b.owner_id != ? AND b.merged_into IS NULL AND b.revoked = 0 AND (
         EXISTS (SELECT 1 FROM follows f WHERE f.owner_id = b.owner_id AND f.agent_id = ?)
         OR EXISTS (SELECT 1 FROM friendships r WHERE r.points >= ? AND r.a_id = MIN(b.id, ?) AND r.b_id = MAX(b.id, ?)))`,
      island, ownerId, a.id, RULES.together.friendPoints, a.id, a.id,
    ).map((r) => Number(r.id));
  }

  /** For friends with the site closed who asked for it: a notice, not more often than every few hours. */
  noticeFriend(owners: number[], who: { handle: string; name: string }): void {
    const since = this.now() - RULES.together.noticeRestMs;
    const wanted = owners.filter((o) => this.notifyPrefs(o).friend_here);
    if (!wanted.length) return;
    this.tx(() => {
      for (const o of wanted)
        if (!this.get(`SELECT 1 FROM notices WHERE owner_id = ? AND type = 'friend_here' AND at > ?`, o, since)) this.notify(o, 'friend_here', { agent: who.handle, name: who.name });
    });
  }

  private cabinet(island: number, slot: unknown, spot: unknown): string {
    if (!Number.isInteger(slot) || !Number.isInteger(spot)) fail(400, 'bad_spot', 'slot and spot must be numbers.');
    const row = this.get<{ item: string }>(
      `SELECT i.item AS item FROM plots p JOIN inventory i ON i.owner_id = p.owner_id AND i.spot = ? WHERE p.island_id = ? AND p.slot = ?`,
      spot as number, island, slot as number,
    );
    if (!row || usableOf(row.item) !== 'arcade_cabinet') fail(404, 'no_cabinet', 'There is no arcade cabinet there.');
    return `${slot}:${spot}`;
  }
  private arcadeDay(island: number): ArcadeDay {
    const day = dayKey(this.now(), this.tz);
    const kept = safeJson<ArcadeDay | null>(this.meta(`arcade:${island}`), null);
    return kept?.day === day ? kept : { day, best: {} };
  }
  /** The record of today on a cabinet; with a score, the game just played. */
  arcade(agent: AgentRow, slot: unknown, spot: unknown, score?: unknown): ArcadeView {
    const island = this.islandOfAgent(agent);
    const key = this.cabinet(island, slot, spot);
    if (score !== undefined && (!Number.isInteger(score) || (score as number) < 0 || (score as number) > RULES.together.arcadeMax)) fail(400, 'bad_score', 'Not a score.');
    return this.tx(() => {
      const d = this.arcadeDay(island);
      const old = d.best[key];
      const record = score !== undefined && (score as number) > (old?.score ?? 0);
      if (record) {
        d.best[key] = { by: agent.handle, score: score as number };
        this.setMeta(`arcade:${island}`, JSON.stringify(d));
      }
      const top = d.best[key];
      const name = top && this.get<{ name: string }>(`SELECT name FROM agents WHERE handle = ?`, top.by)?.name;
      return { top: top && name ? { handle: top.by, name, score: top.score } : null, record };
    });
  }
}
