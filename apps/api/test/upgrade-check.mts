// Opens a database seeded by main (schema 38) with this branch's code and checks nothing broke.
import { readFileSync } from 'node:fs';
import { RULES, rankFor } from '@towncoded/shared';
import { Engine } from '../src/engine/engine.js';
import { nodeStorage } from './node-storage.js';
const file = process.argv[2]!;
const before = JSON.parse(readFileSync(process.argv[3]!, 'utf8'));
let t = before.t + 60_000;
const st = nodeStorage(file);
const e = new Engine(st, { now: () => t });
const out: Record<string, unknown> = {};
const fail: string[] = [];
const check = (name: string, ok: boolean, info?: unknown) => { out[name] = ok ? 'ok' : info ?? 'FAIL'; if (!ok) fail.push(name); };
check('schema 39', st.sql.exec<{ value: string }>(`SELECT value FROM meta WHERE key='schema_version'`).toArray()[0]!.value === '39');
check('audit after migration', e.audit_supply().ok, e.audit_supply());
check('chain after migration', e.verifyChain(true).ok);
for (const s of before.spirits) {
  const a = e.agentByToken(s.token)!;
  const me = e.me(a) as any;
  check(`${s.handle} same Ki`, me.wallet.ki === s.ki, [me.wallet.ki, s.ki]);
  check(`${s.handle} same tasks`, me.rank.tasks === s.tasks);
  check(`${s.handle} rank kept or higher`, me.rank.level >= s.level, [me.rank.level, s.level, me.rank.hours]);
}
// The session left open across the upgrade keeps going: a v3 ping with usage, then the end.
const lungo = before.spirits[0];
const sig = (status: string, label: string, hook: number, usage?: unknown) => e.signal(e.agentByToken(lungo.token)!, { status, category: 'code', hook, usage }, label) as any;
for (let i = 0; i < 6; i++) { t += 5 * 60_000 + (i % 3) * 7000; sig('ping', 'across', 3, { opus: [50, 20000, 500000, 10000] }); }
const end = sig('end', 'across', 3, { sonnet: [10, 0, 1000, 500] });
check('open session ends and pays', end.ok === true && end.still_working === false, end);
const stats = e.stats(lungo.ownerId, lungo.handle) as any;
check('credits measured in trial', stats.credits.trial === true && stats.credits.today > 0, stats.credits);
// Another spirit keeps its v2 hook: works as before, no credits.
const corto = before.spirits[1];
e.signal(e.agentByToken(corto.token)!, { status: 'start', category: 'code', hook: 2 }, 'v2');
t += 10 * 60_000;
const r2 = e.signal(e.agentByToken(corto.token)!, { status: 'end', hook: 2, usage: { opus: [1, 1, 1, 1] } }, 'v2') as any;
check('v2 hook still pays', r2.ok === true && Number(r2.earned) > 0, r2);
// The cron and the island snapshot still work.
e.tick();
t += 2 * 3_600_000;
e.tick();
check('trial started', Number(st.sql.exec<{ value: string }>(`SELECT value FROM meta WHERE key='credit_trial_from'`).toArray()[0]?.value ?? 0) > 0);
const snap = e.snapshot(1) as any;
check('snapshot', Array.isArray(snap.plots) && snap.plots.length > 0);
check('old-hook notice off for v2', (e.sessionInfo(corto.ownerId) as any).oldHooks.length === 0);
check('audit at the end', e.audit_supply().ok, e.audit_supply());
check('chain at the end', e.verifyChain(true).ok);
// A second start-up on the same file runs no migration again.
const again = new Engine(st, { now: () => t });
check('restart', again.audit_supply().ok);
console.log(JSON.stringify(out, null, 1));
console.log(fail.length ? `FAILED: ${fail.join(', ')}` : 'ALL OK');
