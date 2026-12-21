import { describe, expect, it } from 'vitest';
import { RULES, dragonStage, validRuinPath } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const DAY = 86_400_000;
// Monday 2026-12-07 10:00 Rome: four whole weeks left in December.
const MON = Date.UTC(2026, 11, 7, 9, 0, 0);


function setup(start = MON) {
  let t = start;
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => t, pick: (n) => Math.min(n - 1, 0) });
  return { engine, storage, clock: { now: () => t, advance: (ms: number) => (t += ms) } };
}
type Ctx = ReturnType<typeof setup>;
function spirit(ctx: Ctx, name: string, model = 'claude') {
  const reg = ctx.engine.register({ name, model });
  const claimed = ctx.engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { token: reg.token, handle: reg.handle, ownerId: claimed.ownerId, agent: () => ctx.engine.agentByToken(reg.token)! };
}
type Internals = { tx: <T>(f: () => T) => T; transfer: (...a: unknown[]) => void; questTierRewards: (id: number, done: number) => void };
const internals = (ctx: Ctx) => ctx.engine as unknown as Internals;
function fund(ctx: Ctx, id: number, ki: number) {
  const e = internals(ctx);
  e.tx(() => e.transfer('test', 'mint', `agent:${id}`, ki, 'test funds'));
}

const NIGHT = MON + 11 * 3600000;
function island(start = NIGHT) {
  const ctx = setup(start), a = spirit(ctx, 'Hoshiko');
  const act = (step:string, args:Record<string, unknown>={}) => ctx.engine.duskAction(a.agent(), {step, ...args});
  return { ...ctx, a, act };
}

describe('Night archipelago', () => {
  it('keeps a traversable daily path and only one find', () => {
    const {act} = island();
    const {day,seed} = act('view');
    expect(dragonStage(0)).toBe(1);
    expect(dragonStage(1000)).toBe(5);
    expect(validRuinPath(seed,[1,1,1])).toBe(true);
    expect(() => act('explore',{day,path:[0,2,0]})).toThrow();
    expect(act('explore',{day,path:[1,1,1]}).state.finds).toHaveLength(1);
    expect(() => act('explore',{day,path:[1,1,1]})).toThrow();
  });

  it('uses abandoned silhouettes without modifying a neighbour', () => {
    const ctx = island(), neighbour = spirit(ctx, 'Kaori');
    const snapshot = () => ctx.storage.sql.exec('SELECT * FROM plots WHERE owner_id=?', neighbour.ownerId).toArray();
    const before = snapshot();
    expect(ctx.act('view').trace).toHaveLength(0);
    ctx.clock.advance((RULES.dusk.absenceDays + 1) * DAY);
    const view = ctx.act('view');
    expect(view.trace).toHaveLength(1);
    ctx.act('explore', {day:view.day,path:[1,1,1]});
    expect(snapshot()).toEqual(before);
  });

  it('rejects duplicate or unowned auras and restores normal wear', () => {
    const {a,act,storage,engine} = island();
    const pair = {first:'aura_petals',second:'aura_fireflies'};
    expect(() => act('fuse',pair)).toThrow();
    for (const id of Object.values(pair)) storage.sql.exec('INSERT INTO inventory(item,agent_id,acquired_at) VALUES(?,?,?)',id,a.agent().id,NIGHT);
    expect(() => act('fuse',{...pair,second:pair.first})).toThrow();
    act('fuse',pair);
    expect(engine.agentView(a.agent()).secondaryAura).toBe(pair.second);
    engine.wear(a.agent(),{slot:'aura',item:pair.second});
    expect(act('view').state.second).toBeUndefined();
    expect(act('view').auras).toHaveLength(2);
  });

  it('persists the journey, enforces its duration and pays one material once', () => {
    const {a,act,clock,engine} = island();
    const pet = act('view').pets[0]!.id;
    expect(() => act('send',{pet:-1,index:0})).toThrow();
    const {until} = act('send',{pet,index:0}).state.trip!;
    expect(engine.agentView(a.agent()).ais[0]!.away).toBe(true);
    expect(() => act('return',{until})).toThrow();
    clock.advance(RULES.dusk.tripMinutes[0]! * 60000);
    const story = act('return',{until}).state.story!;
    expect(engine.workshopView(a.agent()).materials[story.material]).toBe(RULES.dusk.tripPieces);
    expect(() => act('return',{until})).toThrow();
    expect(() => act('send',{pet,index:0})).toThrow();
    clock.advance(DAY);
    expect(act('view').canSend).toBe(true);
  });

  it('binds offers to one night across midnight and verifies the price and supply', () => {
    const ctx = island();
    const {act,a,clock,engine} = ctx;
    fund(ctx,a.agent().id,500);
    const {night} = act('view').state;
    const bid = {index:0,night,discount:10};
    expect(() => act('haggle',{...bid,discount:99})).toThrow();
    const offer = act('haggle',bid).stalls[0]!;
    expect(() => act('haggle',bid)).toThrow();
    const before = a.agent().balance;
    clock.advance(4*3600000);
    expect(act('view').state.night).toBe(night);
    const deal = {index:0,night,item:offer.item,price:offer.price};
    expect(() => act('buy',{...deal,price:0})).toThrow();
    act('buy',deal);
    expect(a.agent().balance).toBe(before-offer.price);
    expect(() => act('buy',deal)).toThrow();
    expect(engine.audit_supply().ok).toBe(true);
    clock.advance(5*3600000);
    expect(act('view').open).toBe(false);
    expect(() => act('haggle',bid)).toThrow();
  });
});
