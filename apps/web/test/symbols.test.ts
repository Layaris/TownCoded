import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const web = join(import.meta.dirname, '../src');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));

it('every symbol of the game is in our fonts, never left to the ones of the phone', () => {
  const css = readFileSync(join(web, 'symbols.css'), 'utf8');
  const ours = new Set([...css.matchAll(/U\+([0-9A-F]+)/g)].map((m) => String.fromCodePoint(parseInt(m[1]!, 16))));
  const missing = new Map<string, string>();
  for (const file of [...files(web), ...files(join(web, '../../../packages/shared/src'))])
    for (const [found] of readFileSync(file, 'utf8').matchAll(/\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu)) {
      const symbol = [...found][0]!;
      if (!ours.has(symbol)) missing.set(symbol, file.slice(web.length - 3));
    }
  expect([...missing]).toEqual([]);
});
