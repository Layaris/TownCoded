import { expect, it, vi } from 'vitest';
import type { ArenaBody } from '@towncoded/shared';

vi.mock('react', async (real) => ({ ...(await real<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
const { forgetGuests, hearGuests, isGuest, setOwnGuest, useGuests } = await import('../src/three/guests');

const body = (handle: string, name: string, guest = true): ArenaBody => ({
  handle, name, guest, aura: 'aura_azure', style: 'fists', look: { hair: 'bun', hairColor: '#1b1b1f', eyes: '#1b1b1f', skin: '#f2c9a0', beard: 'none' } as ArenaBody['look'], worn: { outfit: 'haori', head: null, aura: 'aura_azure' },
});
const names = () => useGuests().map((g) => g.name).sort();

it('guests of the island come, go, and leave the one steered here alone', () => {
  setOwnGuest(body('guest~me', 'Me'));
  hearGuests({ type: 'guests', all: [body('guest~me', 'Me'), body('guest~a', 'Ayame'), body('hero-1', 'Hero', false)] });
  expect(names()).toEqual(['Ayame', 'Hero', 'Me']);
  expect([isGuest('guest~a'), isGuest('hero-1'), isGuest('nobody')]).toEqual([true, false, false]);
  // Dressed as they said, and living nowhere: no home is looked for.
  expect(useGuests().find((g) => g.name === 'Ayame')).toMatchObject({ outfit: 'haori', plot: null, ais: [{ working: false }] });
  hearGuests({ type: 'guest', body: body('guest~b', 'Botan') });
  hearGuests({ type: 'guest_gone', handle: 'guest~a' });
  hearGuests({ type: 'guest_gone', handle: 'guest~me' });
  expect(names()).toEqual(['Botan', 'Hero', 'Me']);
  // The line of the island drops: who is steered from this page stays on the lawn.
  forgetGuests();
  expect(names()).toEqual(['Me']);
  setOwnGuest(null);
  expect(names()).toEqual([]);
});
