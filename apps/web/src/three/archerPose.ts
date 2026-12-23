import * as THREE from 'three';
import type { Rig } from './fightPose';
import type { Soul } from './spiritMotion';
import type { Archer } from './archers';

const { clamp, lerp } = THREE.MathUtils;
/**
 * In the saddle with the bow: the chest turns sideways, the left arm holds the bow towards the target and the right one draws to the
 * cheek. The legs stay where the saddle wants them. Arms hang down at rest: `x` lifts them ahead, `z` turns them to the side.
 */
export function archerPose({ armL, armR }: Rig, o: Soul, { yaw, pitch, draw }: Archer) {
  const side = clamp(yaw * 0.7, -1.5, 1.5) + 0.42;
  o.chest.yaw = side;
  o.chest.pitch = 0;
  o.chest.roll = 0;
  o.look = { yaw, pitch: -pitch };
  const a = yaw - side, up = -(Math.PI / 2 + pitch);
  armL.rotation.set(up, 0, clamp(a, -1.6, 1.6));
  armR.rotation.set(up - 0.05, 0, lerp(a - 0.1, a + 1.15, draw));
  o.knees = null;
  o.elbows = [0.04, lerp(0.35, 2.1, draw)];
  o.fists = 1;
  o.stiff = false;
}
