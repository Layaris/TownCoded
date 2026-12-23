import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { graphicAsset, names } from '../src/three/graphics';

const root = new URL('../', import.meta.url);
const there = (url: string) => existsSync(new URL(`public${url.split('?')[0]}`, root));

it('every model of the game has its file', () => {
  expect([...names].filter((name) => !there(graphicAsset(name)!))).toEqual([]);
});

it('every file written by hand in the pages and in the styles is there', () => {
  const missing: string[] = [];
  for (const file of readdirSync(new URL('src', root), { recursive: true, encoding: 'utf8' })) {
    if (!/\.(tsx?|css)$/.test(file)) continue;
    const text = readFileSync(new URL(`src/${file}`, root), 'utf8').replaceAll('${graphicsAssets}', '/assets/towncoded-3d-v1');
    for (const [url] of text.matchAll(/\/assets\/[\w./-]+\.(glb|png|webp|jpg|svg|woff2|mp3|ogg|json|bin)\b/g)) if (!there(url)) missing.push(`${file}: ${url}`);
  }
  expect(missing).toEqual([]);
});
