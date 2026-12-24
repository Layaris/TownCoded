import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { opened, release, watched } from '../src/three/Release';

const gone = (thing: THREE.EventDispatcher<{ dispose: object }>) => {
  const seen = { times: 0 };
  thing.addEventListener('dispose', () => seen.times++);
  return seen;
};

it('a scene that closes lets go of what it drew, not of what another one still draws', () => {
  const shape = new THREE.BoxGeometry(), own = new THREE.BoxGeometry(), picture = new THREE.Texture(), paint = new THREE.MeshStandardMaterial({ map: picture });
  const island = new THREE.Scene().add(new THREE.Mesh(shape, paint)), card = new THREE.Scene().add(new THREE.Mesh(shape, paint), new THREE.Mesh(own, paint));
  const [a, b, c, d] = [gone(shape), gone(own), gone(picture), gone(paint)];
  opened(island);
  opened(card);
  release(card);
  expect([a.times, b.times, c.times, d.times]).toEqual([0, 1, 0, 0]);
  release(island);
  expect([a.times, b.times, c.times, d.times]).toEqual([1, 1, 1, 1]);
});

it('what a scene drew and took away before closing is let go too, and only by the renderer that drew it', () => {
  const plain = new THREE.MeshToonMaterial(), model = new THREE.MeshToonMaterial(), told = () => undefined;
  /** A renderer listens to what it draws, as those of three do. */
  const renderer = (...draws: THREE.Material[]) => ({ render: () => draws.forEach((m) => m.addEventListener('dispose', told)) });
  const island = new THREE.Scene(), window = new THREE.Scene().add(new THREE.Mesh(new THREE.BoxGeometry(), model));
  const a = renderer(plain, model), b = renderer(new THREE.MeshBasicMaterial());
  for (const gl of [a, b]) watched(gl);
  opened(island);
  opened(window);
  a.render();
  b.render();
  const [p, m] = [gone(plain), gone(model)];
  release(new THREE.Scene(), b);
  expect([p.times, m.times]).toEqual([0, 0]);
  // The other open scene still draws the model.
  release(island, a);
  expect([p.times, m.times]).toEqual([1, 0]);
  release(island, a);
  expect(p.times).toBe(1);
  release(window);
});

it('every canvas of the game lets go when it closes', () => {
  const dir = new URL('../src/three/', import.meta.url);
  const without = readdirSync(dir).filter((f) => f !== 'Release.tsx' && f.endsWith('.tsx') && /<Canvas\b/.test(readFileSync(new URL(f, dir), 'utf8')) && !readFileSync(new URL(f, dir), 'utf8').includes('<Release />'));
  expect(without).toEqual([]);
});

it('words in a scene are written by our Html, not by the one of drei', () => {
  const src = new URL('../src/', import.meta.url);
  const wrong = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && f !== 'three/Html.tsx' && /import \{[^}]*\bHtml\b[^}]*\} from '@react-three\/drei'/.test(readFileSync(new URL(f, src), 'utf8')));
  expect(wrong).toEqual([]);
});
