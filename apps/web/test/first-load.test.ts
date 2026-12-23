import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect, test } from 'vitest';

/**
 * What every page downloads before showing a word. The 3D library weighs more than all the rest together, and the pages made of
 * text (tutorial, news, ledger, profile) never draw anything: it must come only with the island or with a model.
 */
const SRC = resolve(import.meta.dirname, '../src');
const IMPORT = /^(?:import|export)\s+(?!type\b)([^;'"]*?)\s*(?:from\s+)?'([^']+)'/gm;

function fileOf(from: string, name: string): string | null {
  const base = resolve(dirname(from), name.replace(/\.js$/, ''));
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((f) => existsSync(f) && statSync(f).isFile()) ?? null;
}
/** The files downloaded with `entry`, each with who asked for it, and the ways that end in the 3D library. */
function reach(entry: string) {
  const from = new Map<string, string | null>([[entry, null]]), heavy: string[] = [];
  for (const file of from.keys()) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const [, what, name] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      // Only types: nothing is left of it in the page.
      if (/^\{(\s*type\s[^,}]+,?)+\s*\}$/.test(what!)) continue;
      if (/^(three|@react-three)(\/|$)/.test(name!)) {
        const way = [name!];
        for (let f: string | null = file; f; f = from.get(f) ?? null) way.unshift(relative(SRC, f));
        heavy.push(way.join(' > '));
      } else if (name!.startsWith('.')) {
        const next = fileOf(file, name!);
        if (next && !from.has(next)) from.set(next, file);
      }
    }
  }
  return { files: [...from.keys()].map((f) => relative(SRC, f)), heavy };
}

test('no page of text waits for the 3D library', () => {
  const { files, heavy } = reach(join(SRC, 'main.tsx'));
  expect(files).toContain('App.tsx');
  expect(heavy).toEqual([]);
  for (const page of ['TutorialPage', 'NewsPage', 'ExplorerPage', 'SearchPage', 'GuidePage']) expect(reach(join(SRC, `pages/${page}.tsx`)).heavy, page).toEqual([]);
});
