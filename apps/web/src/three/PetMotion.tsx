import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { AnimationMixer, Vector3, type AnimationClip, type Group } from 'three';
import { useReducedMotion } from './useReducedMotion';

/** The same rig is used at home and in previews. Moving pets keep their walking and hopping motion. */
export function PetMotion({ root, clip, moving }: { root: Group; clip: AnimationClip; moving?: RefObject<boolean> }) {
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
    if (reduced || moving?.current) {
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
