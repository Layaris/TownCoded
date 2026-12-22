// The five portraits of the secret classes, photographed from our own spirits:
//   node scripts/spirits/portraits.mjs [folder] [class ...]     without a folder it writes into apps/web/public/assets/classi
// When the spirits change, make them again with a new VERSION, here and in ClassPick.tsx and AbyssHud.tsx: /assets/* is cached for a year.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = 2, here = dirname(fileURLToPath(import.meta.url));
const CLASSES = {
  ninja: ['#3b2f68', -0.5, { hair: 'spiky', hairColor: '#1b1b1f', eyes: '#7b2cbf', outfit: 'starlight_robe' }],
  samurai: ['#2f5b8c', 0.5, { hair: 'messy', hairColor: '#5b3a29', eyes: '#2b2b33', outfit: 'hakama', arms: 'bokken', fight: ['guard', 0.4] }],
  onmyoji: ['#256a5f', 0.35, { hair: 'long', hairColor: '#f3f3f3', eyes: '#2d6cdf', outfit: 'yukata', fight: ['charge', 0.6] }],
  oni: ['#7d3a32', 0.45, { hair: 'curly', hairColor: '#d7263d', eyes: '#f2a900', skin: '#c68b59', outfit: 'happi', head: 'oni_horns' }],
  miko: ['#80602a', -0.4, { hair: 'bun', hairColor: '#1b1b1f', eyes: '#5b3a29', outfit: 'kimono' }],
};
const args = process.argv.slice(2), into = args[0] && !(args[0] in CLASSES) ? args.shift() : join(here, '../../apps/web/public/assets/classi');
mkdirSync(into, { recursive: true });
for (const [name, [bg, angle, who]] of Object.entries(CLASSES)) {
  if (args.length && !args.includes(name)) continue;
  const raw = join(tmpdir(), `portrait-${name}.png`);
  spawnSync('node', [join(here, 'shoot.mjs'), raw, 'view=quarter', `angle=${angle}`, `bg=${bg}`, `who=${JSON.stringify([who])}`, 'zoom=0.9', 'size=720x900', 'at=0.5'], { stdio: 'inherit' });
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', 'scale=480:600:flags=lanczos', '-c:v', 'libwebp', '-quality', '82', join(into, `${name}-${VERSION}.webp`)], { stdio: 'inherit' });
  rmSync(raw, { force: true });
}
