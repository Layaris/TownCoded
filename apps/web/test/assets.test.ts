import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { HOME_FLOORS, HOME_ROOMS, ITEMS, MOUNT_KINDS } from '@towncoded/shared';
import { expect, it } from 'vitest';
import { shopThumbPath } from '../src/shopThumbs';
import { graphicAsset, names } from '../src/three/graphics';
import { landmarkModels } from '../src/three/Landmarks';
import { pourUrl } from '../src/three/poured';
import { SQUARE_FILES } from '../src/three/VillageFair';

const root = new URL('../', import.meta.url);
const there = (url: string) => existsSync(new URL(`public${url.split('?')[0]}`, root));

it('every model of the game has its file', () => {
  const urls = [
    ...[...names].map((name) => graphicAsset(name)!),
    ...Object.values(landmarkModels).map((name) => `/assets/towncoded-3d-v1/luoghi/${name}.glb`),
    ...[...SQUARE_FILES, 'mast', 'festoon'].map((name) => pourUrl('piazza', name)),
    ...['ambiente/clan_court-v4', 'ambiente/clan_hall-v3', 'ambiente/clan_bell-v3', 'ambiente/clan_dojo-v3', 'ambiente/clan_onsen-v2', 'ambiente/clan_pond-v2', 'ambiente/clan_koi-v2', 'decorazioni/clan_trophy-v2'].map((name) => `/assets/towncoded-3d-v1/${name}.glb`),
  ];
  expect(urls.filter((url) => !there(url))).toEqual([]);
});

it('every thing of the shop has its picture', () => {
  const mounts = MOUNT_KINDS.flatMap((kind) => [`${kind}-cub`, `${kind}-elder`, `egg_${kind}`]);
  const ids = [...[...ITEMS, ...HOME_FLOORS, ...HOME_ROOMS].map((item) => item.id), ...mounts];
  expect(ids.map(shopThumbPath).filter((url) => !there(url))).toEqual([]);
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
