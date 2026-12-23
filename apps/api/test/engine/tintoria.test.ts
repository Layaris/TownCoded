import { describe, expect, it } from 'vitest';
import { DYES, RULES, dyeCrops, saddlePaints, tintsFor } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const D = RULES.dyes;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};
function human(materials: Record<string, number>, pantry: Record<string, number>) {
  const storage = nodeStorage(), e = new Engine(storage, { now: () => Date.parse('2026-12-08T08:00:00Z') });
  const r = e.register({ name: 'Kaze', model: 'claude' });
  e.claim({ code: r.claimUrl.split('/claim/')[1]!, name: 'Kaze', look: {}, ownerId: null });
  const row = () => e.agentByToken(r.token)!;
  storage.sql.exec(`UPDATE agents SET materials = ?, pantry = ? WHERE id = ?`, JSON.stringify(materials), JSON.stringify(pantry), row().id);
  return { e, row, storage };
}

describe('the dye works', () => {
  it('names only crops that grow, and pays missing tints with other pieces', () => {
    expect(dyeCrops()).toBe(true);
    expect(new Set(DYES.map((d) => d.id)).size).toBe(DYES.length);
    expect(tintsFor(D.tints + 3, 0)).toEqual({ tints: D.tints, others: 0 });
    expect(tintsFor(D.tints - 2, 2 * D.swap)).toEqual({ tints: D.tints - 2, others: 2 * D.swap });
    expect(tintsFor(D.tints - 2, 2 * D.swap - 1)).toBeNull();
  });

  it('makes a colour once, taking exactly its price, and wears it for free', () => {
    const { e, row } = human({ design: D.tints - 1, code: 2, docs: D.swap }, { tomato: 1, daikon: 3 });
    expect(code(() => e.wearDye(row(), 'cloth', 'beni'))).toBe('not_owned');
    expect(code(() => e.makeDye(row(), 'corn'))).toBe('unknown_item');
    expect(code(() => e.makeDye(row(), 'sora'))).toBe('no_crops');
    const v = e.makeDye(row(), 'beni');
    expect(v).toMatchObject({ have: ['beni'], tints: 0, others: 2, pantry: { daikon: 3 }, cloth: null });
    expect(v.pantry).not.toHaveProperty('tomato');
    expect(code(() => e.makeDye(row(), 'beni'))).toBe('already_owned');
    expect(code(() => e.makeDye(row(), 'shiro'))).toBe('no_materials');
    expect(e.wearDye(row(), 'cloth', 'beni').cloth).toBe('beni');
    expect(e.agentView(row()).dye).toBe('beni');
    expect(code(() => e.wearDye(row(), 'cloth', 'x'))).toBe('unknown_item');
    expect(e.wearDye(row(), 'cloth', null).cloth).toBeNull();
    expect(e.agentView(row()).dye).toBeUndefined();
  });

  it('dyes the saddle of the mount in use, and another saddle comes in its own colour', () => {
    const { e, row, storage } = human({ design: 200 }, { tomato: 1 });
    e.makeDye(row(), 'beni');
    expect(code(() => e.wearDye(row(), 'saddle', 'beni'))).toBe('no_saddle');
    storage.sql.exec(`INSERT INTO mounts (agent_id, kind, egg, minutes, got_at) VALUES (?, 'fox_celestial', 0, 0, 0)`, row().id);
    storage.sql.exec(`UPDATE agents SET mount = 'fox_celestial' WHERE id = ?`, row().id);
    const again = new Engine(storage, { now: () => Date.parse('2026-12-08T09:00:00Z') });
    expect(code(() => again.wearDye(row(), 'saddle', 'beni'))).toBe('no_saddle');
    again.makeTack(row(), 'saddle_night');
    expect(again.wearDye(row(), 'saddle', 'beni')).toMatchObject({ saddle: 'saddle_night~beni', mount: { kind: 'fox_celestial' } });
    expect(again.agentView(row()).steed?.saddle).toBe('saddle_night~beni');
    expect(saddlePaints('saddle_night~beni')![0]).toBe('#c8283a');
    expect(saddlePaints('saddle_night~beni')![3]).toBe(saddlePaints('saddle_night')![3]);
    expect(again.wearDye(row(), 'saddle', null).saddle).toBe('saddle_night');
    again.makeTack(row(), 'saddle_gold');
    expect(again.dyeWorks(row()).saddle).toBe('saddle_gold');
  });
});
