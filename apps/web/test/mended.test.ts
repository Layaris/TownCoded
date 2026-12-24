import { expect, it } from 'vitest';
import { mended, unpacked } from '../src/mended';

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

it('a model is asked for packed; if the packed one is missing, spoilt or not known to the browser the plain one is taken', async () => {
  const asked: string[] = [];
  const packed = await new Response(new Blob(['glTF of the tree']).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const town = (z: () => Response) => unpacked(async (input) => (asked.push(String(input instanceof Request ? input.url : input)), asked.at(-1)!.includes('.glbz') ? z() : model()));
  expect(await (await town(() => new Response(packed))('/assets/tree.glb?v=2')).text()).toBe('glTF of the tree');
  expect(asked.splice(0)).toEqual(['/assets/tree.glbz?v=2']);
  expect(await (await town(() => new Response(null, { status: 404 }))(new Request('https://town.test/assets/tree.glb'))).text()).toBe('glTF');
  expect(asked.splice(0)).toEqual(['https://town.test/assets/tree.glbz', 'https://town.test/assets/tree.glb']);
  expect(await (await town(() => new Response(packed.slice(0, 20)))('/assets/tree.glb')).text()).toBe('glTF');
  expect(asked.splice(0)).toEqual(['/assets/tree.glbz', '/assets/tree.glb']);
  await town(() => new Response(packed))('/api/v1/world');
  expect(asked).toEqual(['/api/v1/world']);
});
