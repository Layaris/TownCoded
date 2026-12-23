import { ARENA_PLACE } from '@towncoded/shared';
import { expect, test } from 'vitest';
import { trialWorld } from '../src/pages/trialWorld';

test('the server and the page of the free duels agree on the houses that stop a fighter', () => {
  const plots = trialWorld(0, '', 'winter' as never).plots.map((p) => p.slot);
  expect(plots.sort((a, b) => a - b)).toEqual([...ARENA_PLACE.homes]);
});
