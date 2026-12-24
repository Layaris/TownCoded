// The catalogue of the graphics from start to end: photographs everything, then lays out the numbered PDF.
//   node scripts/catalogue/run.mjs <folder> [folder of the photos of duels, games and effects] [--draft]
// About twenty minutes on a computer with four cores and no graphics card. The single steps are the other scripts of this folder.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), [folder, scenes = join(folder ?? '', 'scene')] = args.filter((a) => !a.startsWith('--'));
if (!folder) throw new Error('node scripts/catalogue/run.mjs <folder> [folder of the scenes] [--draft]');
const here = dirname(fileURLToPath(import.meta.url));
const run = (command, ...rest) => spawnSync(command, rest, { stdio: 'inherit' }).status ?? 1;
const step = (name, ...rest) => run(process.execPath, '--no-warnings', join(here, name), ...rest);
if (run('npm', 'run', 'build', '--prefix', join(here, '..', '..'))) process.exit(1);
// A picture that fails does not stop the others: the PDF says what is missing.
const failed = [step('shoot.mjs', folder), step('pages.mjs', folder), step('scenes.mjs', scenes), step('effects.mjs', scenes), step('pdf.mjs', folder, scenes, ...flags)];
process.exit(failed.some(Boolean) ? 1 : 0);
