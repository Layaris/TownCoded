// Quattro aspettative di regressione del secondo audit. Ogni prova usa il proprio SQLite in memoria.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES } from '../packages/shared/src/index.js';
import { Engine } from '../apps/api/src/engine/engine.js';
import { nodeStorage } from '../apps/api/test/node-storage.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function world() {
  let now = Date.UTC(2026, 11, 7, 9);
  const storage = nodeStorage();
  const engine = new Engine(storage, { now: () => now, timezone: 'Europe/Rome' });

  function spirit(name: string, existingOwner?: number) {
    const registration = engine.register({ name, model: 'other' });
    if (existingOwner === undefined) {
      engine.claim({ name, code: registration.claimUrl.split('/claim/')[1]!, look: {}, ownerId: null });
    } else {
      // Un vecchio salvataggio poteva avere due spiriti rivendicati dallo stesso proprietario.
      storage.db.prepare('UPDATE agents SET owner_id = ?, claimed_at = ?, claim_hash = NULL WHERE handle = ?')
        .run(existingOwner, now, registration.handle);
    }
    const agent = () => engine.agentByToken(registration.token)!;
    return { agent, handle: registration.handle, id: agent().id, owner: agent().owner_id! };
  }

  function work(agent: ReturnType<typeof spirit>, minutes: number) {
    engine.signal(agent.agent(), { status: 'start', category: 'code' }, 'audit-local');
    now += minutes * MINUTE;
    engine.signal(agent.agent(), { status: 'end', category: 'code' }, 'audit-local');
  }

  function auditEconomy() {
    assert.ok(engine.audit_supply().ok);
    assert.ok(engine.verifyChain(true).ok);
  }

  return { storage, engine, spirit, work, advance: (ms: number) => { now += ms; }, auditEconomy };
}

test('47 — la guerra si svolge anche senza aprire la pagina del clan', () => {
  const { engine, spirit, work, advance, storage, auditEconomy } = world();
  const a = spirit('Alpha Cedar');
  const b = spirit('Beta Cedar');

  // Guadagnano i Ki per fondare i clan prima della settimana della guerra.
  for (let day = 0; day < 3; day++) {
    work(a, 60);
    work(b, 60);
    advance(DAY - 120 * MINUTE);
  }
  advance(4 * DAY);
  for (const [member, tag] of [[a, 'AAA'], [b, 'BBB']] as const) {
    engine.createClan(member.agent(), { tag, name: 'Clan ' + tag, emblem: 'fox', color: '#e5484d' });
  }
  work(a, 20);
  for (let day = 0; day < 7; day++) {
    engine.tick();
    advance(DAY);
  }
  engine.tick();
  const reward = storage.db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM ledger WHERE kind = 'clan_war' AND to_acct = ?")
    .get('agent:' + a.id)!.total;
  auditEconomy();
  assert.equal(reward, RULES.clanWarReward);
  assert.equal(engine.clan('AAA').war.last?.won, true);
});

test('51 — il bonus dell’ordine raggiunge lo spirito attivo', () => {
  const { engine, spirit, storage, auditEconomy } = world();
  const main = spirit('Main Potter');
  const old = spirit('Old Potter', main.owner);
  const neighbour = spirit('Clay Potter');
  const stock = storage.db.prepare('UPDATE agents SET materials = ? WHERE id = ?');
  for (const member of [old, neighbour]) {
    engine.chooseWorkshop(member.agent(), 'code');
    stock.run(JSON.stringify({ code: 50 }), member.id);
  }
  assert.equal(engine.deliver(old.agent(), 'code', 1).done, false);
  engine.mergeSpirit(main.owner, old.handle, main.handle);
  const before = main.agent().balance;
  const order = engine.workshopView(neighbour.agent()).order!;
  for (const [trade, quantity] of Object.entries(order.need)) {
    stock.run(JSON.stringify({ [trade]: quantity }), neighbour.id);
    engine.deliver(neighbour.agent(), trade, quantity);
  }
  auditEconomy();
  assert.equal(main.agent().balance - before, RULES.orderDoneKi);
  assert.equal(storage.db.prepare('SELECT balance FROM agents WHERE id = ?').get(old.id)!.balance, 0);
});

test('52 — le cinque ore che hanno sbloccato Kozō restano dopo la fusione', () => {
  const { engine, spirit, work, advance, auditEconomy } = world();
  const main = spirit('Main Weaver');
  const old = spirit('Cedar Weaver', main.owner);
  for (let day = 0; day < 5; day++) {
    work(old, 60);
    advance(DAY - 60 * MINUTE);
  }
  const before = engine.me(old.agent()).rank;
  assert.equal(before.title, 'Kozō');
  assert.equal(before.hours, 5);
  engine.mergeSpirit(main.owner, old.handle, main.handle);
  const after = engine.me(main.agent()).rank;
  auditEconomy();
  assert.equal(after.hours, before.hours);
  assert.equal(after.level, before.level);
});

test('58 — registrare di nuovo uno dei cinque dispositivi conserva tutti gli altri', () => {
  const { engine, spirit } = world();
  const owner = spirit('Maple Owl').owner;
  // Il motore salva soltanto gli identificatori. Questa prova non avvia il servizio di invio push.
  const endpoints = ['A', 'B', 'C', 'D', 'E'].map(id => 'https://fcm.googleapis.com/fcm/send/audit-' + id);
  for (const address of endpoints) engine.addPush(owner, address);
  const before = engine.pushEndpoints([owner]).sort();
  assert.deepEqual(before, endpoints);
  engine.addPush(owner, endpoints[4]!);
  assert.deepEqual(engine.pushEndpoints([owner]).sort(), before);
});
