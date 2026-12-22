import * as THREE from 'three';
import type { Ride } from './mountMotion';

export interface Joints {
  b: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

/** From the ground to where the legs begin: what sits on the saddle. */
export const HIPS = 0.53;

const { lerp, smoothstep } = THREE.MathUtils;

/** Astride: knees around the saddle, hands on the reins, the body going with the gallop. `k` is how far it has mounted. */
export function mountedPose({ b, armL, armR, legL, legR }: Joints, ride: Ride, k: number, t: number, second = false) {
  const run = smoothstep(ride.speed, 3, 9);
  const jump = ride.air ? THREE.MathUtils.clamp(ride.vy / 7, -1, 1) : 0;
  const to = (o: THREE.Object3D, x: number, y: number, z: number) => o.rotation.set(lerp(o.rotation.x, x, k), lerp(o.rotation.y, y, k), lerp(o.rotation.z, z, k));
  const bounce = Math.sin(t * 13) * 0.03 * run;
  to(b, 0.04 + run * 0.24 + jump * 0.16 + bounce, 0, 0);
  // The body leans from the hips, that stay on the saddle.
  const tilt = b.rotation.x;
  b.position.lerp(at.set(0, HIPS * (1 - Math.cos(tilt)) + Math.max(0, bounce) * 0.6 + (ride.air ? Math.max(0, -jump) * 0.07 : 0), -HIPS * Math.sin(tilt) - 0.03), k);
  // The legs have no knees: they go forward and around the back of the mount.
  to(legL, -0.95 - run * 0.12, 0, -0.66);
  to(legR, -0.95 - run * 0.12, 0, 0.66);
  if (second) {
    // Holding on to who is in front.
    to(armL, -1.45, 0, 0.12);
    to(armR, -1.45, 0, -0.12);
  } else {
    const pull = Math.sin(t * 2) * 0.03 + bounce;
    to(armL, -1.0 + pull - run * 0.2, 0, 0.2);
    to(armR, -1.0 + pull - run * 0.2, 0, -0.2);
  }
}
const at = new THREE.Vector3();
