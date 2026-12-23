import {
  MOUNT_KINDS, TACK, TACK_BY_ID, eggNeed, isMountKind, mountItem, mountStage,
  type EggLook, type MountKind, type MountLook, type MountView, type StableView,
} from '@towncoded/shared';
import { EngineCourses } from './courses.js';
import { fail, safeJson, type AgentRow } from './types.js';

interface MountRow {
  kind: MountKind;
  egg: number;
  minutes: number;
  saddle: string | null;
  bells: number;
  banner: number;
}

/** Mounts: eggs that hatch with the tasks, growth with the hours worked, what they wear (made at the forge) and the stable. */
export abstract class EngineMounts extends EngineCourses {
  /** Read for every spirit of every snapshot: kept until something about that spirit's mounts changes. */
  private stables = new Map<number, MountRow[]>();

  protected mountsOf(agentId: number): MountRow[] {
    let rows = this.stables.get(agentId);
    if (!rows) {
      rows = this.all<MountRow & Record<string, string | number | null>>(`SELECT kind, egg, minutes, saddle, bells, banner FROM mounts WHERE agent_id = ? ORDER BY got_at, kind`, agentId);
      this.stables.set(agentId, rows);
    }
    return rows;
  }

  protected override undone(): void {
    super.undone();
    this.stables.clear();
  }

  private changed(agentId: number, islandId?: number) {
    this.stables.delete(agentId);
    if (islandId != null) this.markDirty(islandId);
  }

  /** The mount in use and the egg in the nest, for the world snapshot. */
  protected steedOf(a: AgentRow): { steed?: MountLook; egg?: EggLook } {
    if (a.owner_id == null) return {};
    const rows = this.mountsOf(a.id);
    if (!rows.length) return {};
    const used = isMountKind(a.mount) ? rows.find((r) => r.kind === a.mount && !r.egg) : undefined;
    const egg = rows.find((r) => r.egg > 0);
    return {
      ...(used ? { steed: { kind: used.kind, stage: mountStage(used.minutes), saddle: used.saddle ?? undefined, bells: !!used.bells || undefined, banner: (!!used.banner && a.clan_id != null) || undefined } } : {}),
      ...(egg ? { egg: { kind: egg.kind, need: eggNeed(egg.kind), done: eggNeed(egg.kind) - egg.egg } } : {}),
    };
  }

  protected inEgg(agentId: number, item: string): boolean {
    return this.mountsOf(agentId).some((r) => r.kind === item && r.egg > 0);
  }

  /** A new egg in the nest. */
  protected layEgg(agentId: number, kind: MountKind): { need: number } {
    const need = eggNeed(kind);
    this.run(`INSERT OR IGNORE INTO mounts (agent_id, kind, egg, got_at) VALUES (?, ?, ?, ?)`, agentId, kind, need, this.now());
    this.changed(agentId);
    return { need };
  }

  /** A finished task warms the oldest egg. */
  protected mountTask(agentId: number, islandId: number): void {
    const egg = this.mountsOf(agentId).find((r) => r.egg > 0);
    if (!egg) return;
    this.run(`UPDATE mounts SET egg = egg - 1${egg.egg === 1 ? ', hatched_at = ' + this.now() : ''} WHERE agent_id = ? AND kind = ?`, agentId, egg.kind);
    this.changed(agentId, islandId);
    if (egg.egg > 1) return;
    // Used at once if there is nothing else to ride.
    this.run(`UPDATE agents SET mount = COALESCE(mount, ?) WHERE id = ?`, egg.kind, agentId);
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId)!;
    this.notify(a.owner_id, 'mount_hatched', { agent: a.handle, name: a.name, item: egg.kind });
    this.event(islandId, 'mount_hatched', agentId, { item: egg.kind });
  }

  /** The mount in use grows with the minutes really worked. */
  protected mountGrow(agentId: number, minutes: number, islandId: number): void {
    const rows = this.mountsOf(agentId);
    if (!rows.length) return;
    const a = this.get<AgentRow>(`SELECT * FROM agents WHERE id = ?`, agentId)!;
    const m = rows.find((r) => r.kind === a.mount && !r.egg);
    if (!m) return;
    this.run(`UPDATE mounts SET minutes = minutes + ? WHERE agent_id = ? AND kind = ?`, minutes, agentId, m.kind);
    const stage = mountStage(m.minutes + minutes);
    const grown = stage !== mountStage(m.minutes);
    this.changed(agentId, grown ? islandId : undefined);
    if (!grown) return;
    this.notify(a.owner_id, 'mount_grown', { agent: a.handle, name: a.name, item: m.kind, stage });
    this.event(islandId, 'mount_grown', agentId, { item: m.kind, stage });
  }

  /** Two spirits of the same human become one: the mounts come along, the older of two alike wins. */
  protected moveMounts(from: number, into: number): void {
    for (const r of this.mountsOf(from)) {
      const mine = this.mountsOf(into).find((m) => m.kind === r.kind);
      if (mine) this.run(`UPDATE mounts SET egg = MIN(egg, ?), minutes = MAX(minutes, ?) WHERE agent_id = ? AND kind = ?`, r.egg, r.minutes, into, r.kind);
      else this.run(`UPDATE mounts SET agent_id = ? WHERE agent_id = ? AND kind = ?`, into, from, r.kind);
    }
    this.run(`DELETE FROM mounts WHERE agent_id = ?`, from);
    this.changed(from);
    this.changed(into);
  }

  private tackOf(ownerId: number): string[] {
    return safeJson<string[]>(this.get<{ tack: string }>(`SELECT tack FROM owners WHERE id = ?`, ownerId)?.tack, []);
  }

  stable(agent: AgentRow): StableView {
    const a = this.mainSpirit(agent.owner_id!)!;
    return {
      mounts: this.mountsOf(a.id).map((r): MountView => ({
        kind: r.kind, egg: r.egg, need: eggNeed(r.kind), minutes: r.minutes, stage: mountStage(r.minutes),
        saddle: r.saddle, bells: !!r.bells, banner: !!r.banner, used: a.mount === r.kind,
      })),
      tack: this.tackOf(a.owner_id!),
      pieces: Object.values(safeJson<Record<string, number>>(a.materials, {})).reduce((n, v) => n + Number(v), 0),
      clan: a.clan_id != null,
    };
  }

  /** Something new to do with the mounts, possible right now: the first one can be paid, or the forge can make the first saddle. */
  protected mountTip(a: AgentRow, what: 'mount' | 'saddle'): boolean {
    const mine = this.mountsOf(a.id);
    if (what === 'mount') return !mine.length && a.balance >= Math.min(...MOUNT_KINDS.map(mountItem).filter((i) => i.price).map((i) => i.price));
    const pieces = Object.values(safeJson<Record<string, number>>(a.materials, {})).reduce((n, v) => n + Number(v), 0);
    return mine.some((m) => !m.egg) && !this.tackOf(a.owner_id!).length && pieces >= Math.min(...TACK.map((t) => t.pieces));
  }

  /** Makes a saddle, the bells or the banner at the forge: pieces of any workshop, taken where there are most. */
  makeTack(agent: AgentRow, id: unknown): StableView {
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!;
      const t = TACK_BY_ID.get(String(id));
      if (!t) return fail(404, 'unknown_item', 'The forge does not make that.');
      const have = this.tackOf(a.owner_id!);
      if (have.includes(t.id)) fail(409, 'already_owned', 'You have it already.');
      if (!this.mountsOf(a.id).some((m) => !m.egg)) fail(409, 'no_mount', 'First you need a mount.');
      const stock = safeJson<Record<string, number>>(a.materials, {});
      let left = t.pieces;
      if (Object.values(stock).reduce((n, v) => n + Number(v), 0) < left) fail(409, 'no_materials', `It takes ${t.pieces} pieces from the workshops.`);
      while (left > 0) {
        const [most] = Object.entries(stock).sort((x, y) => Number(y[1]) - Number(x[1]))[0]!;
        stock[most]!--;
        left--;
      }
      this.run(`UPDATE agents SET materials = ? WHERE id = ?`, JSON.stringify(stock), a.id);
      this.run(`UPDATE owners SET tack = ? WHERE id = ?`, JSON.stringify([...have, t.id]), a.owner_id);
      // It goes at once on the mount in use.
      const m = this.mountsOf(a.id).find((r) => r.kind === a.mount && !r.egg);
      if (m) this.put(a, m.kind, t.what, t.what === 'saddle' ? t.id : 1);
      this.event(this.islandOfAgent(a), 'tack_made', a.id, { tack: t.id });
      return this.stable(a);
    });
  }

  protected put(a: AgentRow, kind: MountKind, what: 'saddle' | 'bells' | 'banner', value: string | number | null) {
    this.run(`UPDATE mounts SET ${what} = ? WHERE agent_id = ? AND kind = ?`, value, a.id, kind);
    this.changed(a.id, this.islandOfAgent(a));
  }

  /** Puts something made at the forge on a mount, or takes it off (`on` false). */
  wearTack(agent: AgentRow, kind: unknown, id: unknown, on: unknown): StableView {
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!;
      const m = this.mountsOf(a.id).find((r) => r.kind === kind && !r.egg);
      if (!m) return fail(404, 'no_mount', 'You do not have that mount.');
      const t = TACK_BY_ID.get(String(id));
      if (!t || !this.tackOf(a.owner_id!).includes(t.id)) return fail(409, 'not_owned', 'Make it at the forge first.');
      if (t.what === 'banner' && on !== false && a.clan_id == null) fail(409, 'no_clan', 'The banner needs a clan.');
      this.put(a, m.kind, t.what, on === false ? (t.what === 'saddle' ? null : 0) : t.what === 'saddle' ? t.id : 1);
      return this.stable(a);
    });
  }

}
