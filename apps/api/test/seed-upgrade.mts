// Seeds a database with the code of main (schema 38): spirits, long pinged work, homes, items, an open session.
import { writeFileSync } from 'node:fs';
import { Engine } from '../src/engine/engine.js';
import { nodeStorage } from './node-storage.js';
const file = process.argv[2]!;
const MIN = 60_000;
let t = Date.UTC(2026, 11, 9, 7, 0, 0);
const st = nodeStorage(file);
const e = new Engine(st, { now: () => t });
const spirits = ['Claude Lungo', 'Codex Corto', 'Gemini Medio', 'Haiku Svelto'].map((name, i) => {
  const reg = e.register({ name, model: ['claude', 'chatgpt', 'gemini', 'claude'][i]! });
  const c = e.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
  return { name, token: reg.token, handle: reg.handle, ownerId: c.ownerId, agent: () => e.agentByToken(reg.token)! };
});
const sig = (s: (typeof spirits)[number], status: string, label: string, hook = 2) => e.signal(s.agent(), { status, category: 'code', hook }, label);
// Long days of work for the first spirit (many tasks and hours), shorter for the others.
for (let day = 0; day < 6; day++) {
  for (const [i, s] of spirits.entries()) {
    const turns = [10, 3, 5, 2][i]!;
    for (let k = 0; k < turns; k++) {
      sig(s, 'start', `job${k}`);
      const len = [40, 15, 25, 6][i]!;
      for (let m = 0; m < len; m += 5) {
        t += 5 * MIN + ((m / 5) % 3) * 7000;
        sig(s, 'ping', `job${k}`);
      }
      sig(s, 'end', `job${k}`);
      t += 3 * MIN;
    }
  }
  t += 10 * 3_600_000;
  e.tick();
}
// Shopping: homes and a decoration where affordable.
for (const s of spirits) {
  for (const item of ['home_hut', 'home_minka', 'stone_lantern', 'bonsai']) {
    try { e.purchase(s.agent(), item); } catch {}
  }
}
// An open session left running across the upgrade.
sig(spirits[0]!, 'start', 'across');
t += 6 * MIN;
sig(spirits[0]!, 'ping', 'across');
const snapshot = spirits.map((s) => {
  const me = e.me(s.agent()) as any;
  return { handle: s.handle, token: s.token, ownerId: s.ownerId, ki: me.wallet.ki, tasks: me.rank.tasks, level: me.rank.level };
});
writeFileSync(file + '.json', JSON.stringify({ t, spirits: snapshot, audit: e.audit_supply(), chain: e.verifyChain(true).ok, schema: st.sql.exec(`SELECT value FROM meta WHERE key='schema_version'`).toArray()[0] }, null, 1));
console.log('seeded', JSON.stringify(snapshot), 'audit', JSON.stringify(e.audit_supply()));
