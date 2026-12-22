import { useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { onStage } from './onStage';
import { PetMind, type PetAct } from './petMotion';
import type { PetFrame } from './petRig';
import { useReducedMotion } from './useReducedMotion';

const at = new Vector3();
const DETAIL = 130;

/** Gives an animal its movements. Far away they are drawn less often, out of sight not at all. */
export function PetLife({ body, act, still = false }: { body: PetFrame; act?: RefObject<PetAct>; /** A statue: it only gets lighter from afar. */ still?: boolean }) {
  const mind = useMemo(() => new PetMind(body), [body]);
  const reduced = useReducedMotion();
  const waited = useMemo(() => ({ time: 0, now: 0 }), [body]);
  useFrame((frame, dt) => {
    waited.now += dt;
    waited.time += dt;
    // The place it stands in: the animal itself is only shifted to its middle.
    const where = body.root.parent ?? body.root;
    if (!onStage(frame, where, 1.6)) return;
    const far = at.setFromMatrixPosition(where.matrixWorld).distanceToSquared(frame.camera.position);
    // How tall it is on the screen: under this many pixels a fifth of the triangles draws the same animal.
    const { projectionMatrix } = frame.camera;
    body.detail((body.shape.height * frame.gl.domElement.height * 0.5 * projectionMatrix.elements[5]!) ** 2 < DETAIL ** 2 * far);
    if (reduced || still) return;
    if (waited.time < (far > 55 ** 2 ? 0.12 : far > 28 ** 2 ? 0.045 : 0)) return;
    mind.follow(where, waited.now, waited.time, act?.current ?? undefined);
    waited.time = 0;
  });
  return null;
}
