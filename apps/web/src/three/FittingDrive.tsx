import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { isMountKind, strollGear } from '@towncoded/shared';
import { advance, type Body } from './walkGround';
import type { Walk } from './walkers';

/** What the spirit does in the fitting room. Each new `jump` number is one more jump. */
export interface Fitting {
  walk: boolean;
  jump: number;
}
type Worn = { shoes?: string | null; charm?: string | null; gadget?: string | null; mount?: string | null };

const ground = () => true;
const STEP = 1 / 90;
/** Seconds between the jumps it makes by itself, and how fast it turns around to be seen from every side. */
const EVERY = 3.4;
const TURN = 0.55;

/**
 * Walks the spirit of a preview on the spot, with the real rules of the walk: winged shoes hurry, a feather jumps
 * higher, the fan jumps twice, the umbrella glides, a mount carries.
 */
export function FittingDrive({ drive, fitting, worn }: { drive: RefObject<Walk | null>; fitting: Fitting; worn: Worn }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const body = useRef<Body>({ x: 0, y: 0, z: 0, yaw: 0.5, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 });
  const wait = useRef(1.6);
  const asked = useRef(false);
  const first = useRef(fitting.jump);
  useEffect(() => {
    if (fitting.jump === first.current) return;
    first.current = fitting.jump;
    asked.current = true;
  }, [fitting.jump]);
  useEffect(() => () => void (drive.current = null), [drive]);
  useFrame((_, dt) => {
    const b = body.current;
    const riding = !!worn.mount;
    const gear = strollGear(worn, riding);
    b.cloud = riding && fitting.walk;
    b.paws = isMountKind(worn.mount);
    b.lift = true;
    if (fitting.walk && !riding && (wait.current -= dt) <= 0) {
      wait.current = EVERY;
      asked.current = true;
    }
    if (fitting.walk) b.yaw += dt * TURN;
    const wish = fitting.walk ? { x: Math.sin(b.yaw), z: Math.cos(b.yaw) } : { x: 0, z: 0 };
    let left = Math.min(dt, 0.1);
    while (left > 0) {
      const slice = Math.min(left, STEP);
      left -= slice;
      // The second jump of the fan comes when the first is over its top.
      const again = gear.air > 0 && !b.grounded && !b.spent && b.vy < 0.4;
      advance(b, wish, (asked.current && b.grounded) || again, [], ground, slice, gear);
      if (!b.grounded) asked.current = false;
      b.x = b.z = 0;
    }
    // Standing still on the ground is the portrait as it always was.
    drive.current = fitting.walk || !b.grounded || b.speed > 0.05 ? b : null;
    // Room above the head for the jumps.
    if (camera instanceof PerspectiveCamera) {
      // A whole mount does not fit where a spirit does.
      const zoom = worn.mount === 'dragon_sky' ? 0.58 : isMountKind(worn.mount) ? 0.66 : fitting.walk || drive.current ? 0.74 : 1;
      if (Math.abs(camera.zoom - zoom) > 0.002) {
        camera.zoom += (zoom - camera.zoom) * Math.min(1, dt * 5);
        // The floor goes down with it: what flies up stays in the picture.
        camera.setViewOffset(size.width, size.height, 0, -size.height * (b.paws ? 0.08 : 0.17 * ((1 - camera.zoom) / 0.26)), size.width, size.height);
        camera.updateProjectionMatrix();
      }
    }
  }, -1);
  return null;
}
