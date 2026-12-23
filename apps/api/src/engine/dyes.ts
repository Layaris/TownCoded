import { DYE_BY_ID, DYES, cropsFor, isDye, isMountKind, mountStage, saddleOf, tintsFor, type DyeView } from '@towncoded/shared';
import { EnginePastimes } from './pastimes.js';
import { fail, safeJson, type AgentRow } from './types.js';

type Box = Record<string, number>;
/** The workshop whose pieces are tints. */
const TINTS = 'design';

/** The dye works: a colour is made once (`extras` kind `dyes`), then worn on clothes and saddles as often as one likes. Looks only. */
export abstract class EngineDyes extends EnginePastimes {
  private dyesOf(ownerId: number): string[] {
    return this.extra<string[]>(ownerId, 'dyes', []);
  }
  private piecesOf(a: AgentRow) {
    const stock = safeJson<Box>(a.materials, {}), tints = Number(stock[TINTS] ?? 0);
    return { stock, tints, others: Object.values(stock).reduce((n, v) => n + Number(v), 0) - tints };
  }

  dyeWorks(agent: AgentRow): DyeView {
    const a = this.mainSpirit(agent.owner_id!)!, { tints, others } = this.piecesOf(a);
    const m = isMountKind(a.mount) ? this.mountsOf(a.id).find((r) => r.kind === a.mount && !r.egg) : undefined;
    return {
      have: this.dyesOf(a.owner_id!), tints, others, pantry: safeJson<Box>(a.pantry, {}), cloth: a.dye ?? null, saddle: m?.saddle ?? null,
      mount: m ? { kind: m.kind, stage: mountStage(m.minutes), saddle: m.saddle ?? undefined, bells: !!m.bells || undefined } : null,
    };
  }

  makeDye(agent: AgentRow, id: unknown): DyeView {
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!, dye = DYE_BY_ID.get(String(id)), have = this.dyesOf(a.owner_id!);
      if (!dye) return fail(404, 'unknown_item', 'No such colour.');
      if (have.includes(dye.id)) fail(409, 'already_owned', 'You have it already.');
      const { stock, tints, others } = this.piecesOf(a), pantry = safeJson<Box>(a.pantry, {}), cost = tintsFor(tints, others);
      if (!cost) return fail(409, 'no_materials', 'Not enough pieces from the workshops.');
      if (!cropsFor(dye, pantry)) fail(409, 'no_crops', 'The harvest for this colour is missing.');
      stock[TINTS] = tints - cost.tints;
      for (let left = cost.others; left > 0; left--) {
        const [most] = Object.entries(stock).filter(([k]) => k !== TINTS).sort((x, y) => Number(y[1]) - Number(x[1]))[0]!;
        stock[most]!--;
      }
      for (const [crop, n] of Object.entries(dye.crops)) if (!(pantry[crop]! -= n)) delete pantry[crop];
      this.run(`UPDATE agents SET materials = ?, pantry = ? WHERE id = ?`, JSON.stringify(stock), JSON.stringify(pantry), a.id);
      this.setExtra(a.owner_id!, 'dyes', [...have, dye.id]);
      return this.dyeWorks(a);
    });
  }

  /** Puts a colour on the clothes or on the saddle in use; null washes it out. */
  wearDye(agent: AgentRow, what: unknown, id: unknown): DyeView {
    return this.tx(() => {
      const a = this.mainSpirit(agent.owner_id!)!, dye = id == null ? null : isDye(id) ? id : fail(404, 'unknown_item', 'No such colour.');
      if (dye && !this.dyesOf(a.owner_id!).includes(dye)) fail(409, 'not_owned', 'Make this colour first.');
      if (what === 'saddle') {
        const m = this.mountsOf(a.id).find((r) => r.kind === a.mount && !r.egg), on = saddleOf(m?.saddle);
        if (!m || !on) return fail(409, 'no_saddle', 'The mount in use wears no saddle.');
        this.put(a, m.kind, 'saddle', dye ? `${on.saddle}~${dye}` : on.saddle);
      } else {
        this.run(`UPDATE agents SET dye = ? WHERE id = ?`, dye, a.id);
        this.markDirty(this.islandOfAgent(a));
      }
      return this.dyeWorks(this.mainSpirit(a.owner_id!)!);
    });
  }

  /** The first colour can be made right now. */
  protected dyeTip(a: AgentRow): boolean {
    const { tints, others } = this.piecesOf(a), pantry = safeJson<Box>(a.pantry, {});
    return !!tintsFor(tints, others) && DYES.some((d) => cropsFor(d, pantry)) && !this.dyesOf(a.owner_id!).length;
  }
}
