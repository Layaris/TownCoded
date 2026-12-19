import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps each production model below 1.5 MiB and checks its GLB header', () => {
  const root = new URL('../../../web/public/assets/', import.meta.url);
  const models = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(path => path.endsWith('.glb'));
  expect(models.length).toBeGreaterThan(0);
  for (const model of models) {
    const bytes = readFileSync(new URL(model, root));
    expect(bytes.length, model).toBeLessThan(1.5 * 1024 ** 2);
    expect(bytes.subarray(0,4).toString(), model).toBe('glTF');
    expect(bytes.readUInt32LE(8), model).toBe(bytes.length);
  }
});
