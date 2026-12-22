import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AnimationMixer, Vector3, type AnimationClip, type Group } from 'three';
import { useReducedMotion } from './useReducedMotion';

/** Models with a recorded clip of their own, such as the dragon kite. Pets and familiars move with petMotion.ts. */
export function ClipMotion({ root, clip }: { root: Group; clip: AnimationClip }) {
  const mixer = useMemo(() => new AnimationMixer(root), [root]);
  const reduced = useReducedMotion();
  const projected = useMemo(() => new Vector3(), []);
  useEffect(() => {
    mixer.clipAction(clip).play();
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    };
  }, [mixer, clip, root]);
  useFrame(({ camera }, delta) => {
    if (reduced) {
      if (mixer.time !== 0) mixer.setTime(0);
      return;
    }
    // matrixWorld was updated by the previous render. Keep a margin for tails near the frame edge.
    projected.setFromMatrixPosition(root.matrixWorld).project(camera);
    if (Math.abs(projected.x) > 1.25 || Math.abs(projected.y) > 1.25 || Math.abs(projected.z) > 1) return;
    mixer.update(Math.min(delta, .1));
  });
  return null;
}
