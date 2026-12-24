import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { hearClock, townNow } from '../src/townClock';

it('a device with the wrong hour counts with the hour of the town', () => {
  const far = () => Math.round((townNow() - Date.now()) / 1000);
  const here = Date.now();
  hearClock(here + 1400, here);
  hearClock(NaN, here);
  expect(far()).toBe(0);
  // One hour behind: a header that arrives a second later does not make the countdowns jump.
  hearClock(here + 3_600_000, here);
  hearClock(here + 3_600_900, here + 2000);
  expect(far()).toBe(3600);
  // Somebody set it right while the page was open.
  hearClock(here - 600, here);
  expect(far()).toBe(0);
});

/** Its parties last from when this page saw them begin. */
const OWN = 'three/WorldScene.tsx';

it('no page compares an hour of the server with that of the device', () => {
  const src = new URL('../src/', import.meta.url), found: string[] = [];
  for (const f of readdirSync(src, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('thumbs') && f !== OWN))
    readFileSync(new URL(f, src), 'utf8').split('\n').forEach((line, i) => /(endsAt|expiresAt|nextAt|resetsAt|readyAt|Until!?|\.until|\.at) ?[-<>=]+ ?Date\.now\(\)|Date\.now\(\) ?[<>]=? ?\w+\.\w+/.test(line) && found.push(`${f}:${i + 1} ${line.trim().slice(0, 90)}`));
  expect(found).toEqual([]);
});
