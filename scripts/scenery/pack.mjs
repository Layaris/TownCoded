// Compresses the scenery and puts it in the game, folder by folder:  node scripts/scenery/pack.mjs <folder> [text ...]
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [from, ...only] = process.argv.slice(2);
for (const group of readdirSync(from)) {
  const files = readdirSync(join(from, group)).filter((f) => f.endsWith('.glb') && (!only.length || only.some((t) => `${group}/${f}`.includes(t)))).map((f) => join(from, group, f));
  if (!files.length) continue;
  const OUT = join(here, '../../apps/web/public/assets/towncoded-3d-v1', group);
  const { status } = spawnSync(process.execPath, [join(here, '../mounts/pack.mjs'), ...files], { stdio: 'inherit', env: { ...process.env, OUT } });
  if (status) process.exit(status);
}
