import { expect, it } from 'vitest';
import { mended } from '../src/mended';

const page = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
const model = () => new Response('glTF', { headers: { 'content-type': 'model/gltf-binary' } });

it('a file kept by mistake as a page is asked for again, once', async () => {
  const asked: (string | undefined)[] = [];
  const get = mended(async (_, init) => (asked.push(init?.cache), init?.cache === 'reload' ? model() : page()));
  expect(await (await get('/assets/a/tree-v2.glb?v=2')).text()).toBe('glTF');
  expect(asked).toEqual([undefined, 'reload']);
});

it('a file that is really missing says so, everything else passes untouched', async () => {
  const get = mended(async () => page());
  expect((await get('/assets/gone.glb')).status).toBe(404);
  expect((await get('/world/2')).status).toBe(200);
  let calls = 0;
  await mended(async () => (calls++, model()))(new Request('https://town.test/assets/tree.glb'));
  expect(calls).toBe(1);
});
