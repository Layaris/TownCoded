// Compresses the scenery and puts it in the game, folder by folder:  node scripts/scenery/pack.mjs <folder> [text ...]
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Heavy things that stand on the island: they carry a coarse copy for when they are far. */
const AFAR = /bait_stall|familiar_pen|familiar_tomb/;
const here = dirname(fileURLToPath(import.meta.url));
const [from, ...only] = process.argv.slice(2);
for (const group of readdirSync(from)) {
  const files = readdirSync(join(from, group)).filter((f) => f.endsWith('.glb') && (!only.length || only.some((t) => `${group}/${f}`.includes(t)))).map((f) => join(from, group, f));
  if (!files.length) continue;
  const OUT = join(here, '../../apps/web/public/assets/towncoded-3d-v1', group);
  for (const far of [true, false]) {
    const some = files.filter((f) => AFAR.test(f) === far);
    if (!some.length) continue;
    const { status } = spawnSync(process.execPath, [join(here, '../mounts/pack.mjs'), ...some], { stdio: 'inherit', env: { ...process.env, OUT, AFAR: far ? '1' : '' } });
    if (status) process.exit(status);
  }
}
