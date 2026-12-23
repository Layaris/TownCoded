import type * as THREE from 'three';

/** The bones every animal has and how it is made. The animals are sculpted in scripts/creatures, creature.ts loads them, petMotion.ts moves them. */

/** `keeper`: who stands behind a counter and never leaves it. `guest`: who stands with something in its hands, so it only looks around. */
export type Build = 'paws' | 'sitter' | 'keeper' | 'guest' | 'hopper' | 'bird' | 'dragon' | 'koi' | 'wisp';

/** Left is -x: the left of the animal as it looks at you. */
export const BONES = ['root', 'body', 'head', 'tail', 'tip', 'frontL', 'frontR', 'backL', 'backR', 'earL', 'earR', 'wingL', 'wingR', 'eyes'] as const;
export type BoneName = (typeof BONES)[number];

export interface Anatomy {
  build: Build;
  height: number;
  /** From the hips to the ground. */
  leg: number;
  /** Where its middle is, as a part of its height: 0 for fish. */
  middle: number;
}

/** What moves: any animal with these bones (petMotion.ts). */
export interface PetFrame {
  readonly root: THREE.Group;
  readonly bones: Record<BoneName, THREE.Bone>;
  /** Bones only some have: elbows and hocks (`frontLb`), the end of the tail (`end`), more tails (`tail2`, `tip2`...). */
  readonly more: ReadonlyMap<string, THREE.Bone>;
  readonly shape: Anatomy;
  rest(name: BoneName, out?: THREE.Vector3): THREE.Vector3;
  detail(far: boolean): void;
}
