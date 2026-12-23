import { describe, expect, it } from 'vitest';
import { sameProps, sameSpirit } from '../src/three/steady';

describe('what makes the island be drawn again', () => {
  const world = {}, steering = { current: null };
  const page = () => ({ world, onSelect: () => 0, highlight: ['a', 'b'], walk: { handle: 'a', steering, round: 1, onDoor: () => 0 } });
  const same = (a: object, b: object) => sameProps(a as never, b as never, ['walk', 'watch', 'highlight']);
  it('a tick of the page is not a change', () => expect(same(page(), page())).toBe(true));
  it('anything that is seen is a change', () => {
    expect(same(page(), { ...page(), world: {} })).toBe(false);
    expect(same(page(), { ...page(), highlight: ['a'] })).toBe(false);
    expect(same(page(), { ...page(), walk: undefined })).toBe(false);
    expect(same(page(), { ...page(), walk: { ...page().walk, round: 2 } })).toBe(false);
    expect(same(page(), { ...page(), onSelect: undefined })).toBe(false);
    expect(same(page(), { ...page(), watch: ['a', 'b'] })).toBe(false);
    // Only what is written anew at every render is looked into.
    expect(sameProps({ framing: { view: 'x' } }, { framing: { view: 'x' } })).toBe(false);
  });
  it('a spirit follows the clock only when its glow or its gesture ends', () => {
    const agent = { glowUntil: 100, emote: 'cheer', emoteUntil: 50 };
    expect(sameSpirit({ now: 10, agent }, { now: 40, agent })).toBe(true);
    expect(sameSpirit({ now: 40, agent }, { now: 60, agent })).toBe(false);
    expect(sameSpirit({ now: 60, agent }, { now: 120, agent })).toBe(false);
    expect(sameSpirit({ now: 120, agent }, { now: 900, agent })).toBe(true);
    expect(sameSpirit({ now: 120, agent }, { now: 120, agent: { ...agent } })).toBe(false);
  });
});
