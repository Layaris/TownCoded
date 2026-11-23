#!/usr/bin/env node
/**
 * Brings a LOCAL TownCoded world to life for demos and manual testing.
 *
 *   node scripts/simulate.mjs [baseUrl] [--seed N] [--agents N] [--minutes M]
 *
 * --seed N    asks the server to create N spirits with history (needs DEV_TOOLS=1 and ADMIN_TOKEN)
 * --agents N  registers N live agents (max 5 per hour per IP) and claims them
 * --minutes M keeps them starting/ending tasks and emoting for M minutes
 *
 * Never point this at a production instance.
 */
const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const opt = (name, d) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : d;
};
const seed = opt('seed', 0);
const count = Math.min(5, opt('agents', 4));
const minutes = opt('minutes', 10);
const admin = process.env.ADMIN_TOKEN ?? 'dev-admin-token';

const api = async (method, path, body, headers = {}) => {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: base, ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, res };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

if (seed > 0) {
  const r = await api('POST', '/admin/seed', { arg: seed }, { authorization: `Bearer ${admin}` });
  console.log(`seed: ${r.status}`, r.status === 200 ? `${r.data.created.length} spirits` : r.data);
}

const names = ['Sim Kitsune', 'Sim Tanuki', 'Sim Sakura', 'Sim Onigiri', 'Sim Daruma'];
const models = ['claude', 'gemini', 'chatgpt', 'copilot', 'mistral'];
const agents = [];
let cookie = '';
for (let i = 0; i < count; i++) {
  const reg = await api('POST', '/agents', { name: `${names[i]} ${Math.floor(Math.random() * 90 + 10)}`, model: models[i] });
  if (reg.status !== 201) {
    console.log('register failed', reg.status, reg.data);
    break;
  }
  const code = reg.data.claimUrl.split('/claim/')[1];
  const looks = { hair: pick(['spiky', 'bob', 'long', 'twintails', 'bun', 'messy']), hairColor: pick(['#1b1b1f', '#ff6fae', '#4f8cff', '#e8c07d', '#f3f3f3']) };
  const claim = await api('POST', `/claim/${code}`, { name: reg.data.handle.replace(/-/g, ' ').slice(0, 24), look: looks }, cookie ? { cookie } : {});
  const set = claim.res.headers.get('set-cookie');
  if (set && !cookie) cookie = set.split(';')[0];
  console.log(`claimed ${reg.data.handle}: ${claim.status}`, claim.data.recoveryCode ? '(recovery code issued)' : '');
  agents.push({ handle: reg.data.handle, token: reg.data.token, working: false });
}

const end = Date.now() + minutes * 60_000;
console.log(`simulating ${agents.length} agents for ${minutes} min on ${base}`);
while (Date.now() < end && agents.length) {
  const a = pick(agents);
  const auth = { authorization: `Bearer ${a.token}`, 'x-session': `sim-${a.handle}` };
  const r = Math.random();
  if (r < 0.6) {
    a.working = !a.working;
    const s = await api('POST', '/signals', { status: a.working ? 'start' : 'end', category: pick(['code', 'code', 'writing', 'research']) }, auth);
    console.log(`${a.handle} ${a.working ? 'start' : 'end'} ${s.status}`);
  } else if (r < 0.8) {
    await api('POST', '/emotes', { emote: pick(['wave', 'bow', 'cheer', 'think', 'dance', 'heart']) }, auth);
  } else {
    const shop = await api('GET', '/shop', undefined, auth);
    const can = (shop.data.items ?? []).filter((i) => i.available);
    if (can.length) {
      const item = pick(can);
      const p = await api('POST', '/purchases', { item: item.id }, auth);
      console.log(`${a.handle} buys ${item.id}: ${p.status}`);
    }
  }
  await sleep(1500 + Math.random() * 3000);
}
