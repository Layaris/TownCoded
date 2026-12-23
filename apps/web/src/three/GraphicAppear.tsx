import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';
import { useThree } from '@react-three/fiber';
import { warmed } from './warm';
import { GraphicAsset } from './GraphicAssetBoundary';

/** How long an empty place waits before the voxel draft stands in for a slow model. */
const PATIENCE_MS = 12000;
const GROW_MS = 450;

const growing = new Map<Group, number>();
let running = false;
function step(now: number) {
  for (const [group, since] of growing) {
    const t = Math.min(1, Math.max(0, (now - since) / GROW_MS));
    group.scale.setScalar(Math.max(.001, 1 - (1 - t) ** 3));
    if (t === 1) growing.delete(group);
  }
  running = growing.size > 0;
  if (running) requestAnimationFrame(step);
}
/** Rise from the ground, once. */
function grow(group: Group) {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  group.scale.setScalar(.001);
  growing.set(group, performance.now());
  if (!running) {
    running = true;
    requestAnimationFrame(step);
  }
}

function Appear({ waited, children }: { waited: () => boolean; children: ReactNode }) {
  const group = useRef<Group>(null);
  const get = useThree((s) => s.get);
  useLayoutEffect(() => {
    const node = group.current;
    if (!node || !waited()) return;
    let gone = false;
    const { gl, camera, scene } = get();
    node.visible = false;
    void warmed(gl, node, camera, scene).then(() => {
      if (gone) return;
      node.visible = true;
      grow(node);
    });
    return () => { gone = true; growing.delete(node); node.visible = true; node.scale.setScalar(1); };
  }, [waited, get]);
  return <group ref={group}>{children}</group>;
}

function Waiting({ onWait, children }: { onWait: () => void; children: ReactNode }) {
  const [late, setLate] = useState(false);
  useLayoutEffect(onWait, [onWait]);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(id);
  }, []);
  return late ? children : null;
}

/**
 * A model that comes from the network. Its place stays empty for a moment, then the model grows out of the ground:
 * no more voxel drafts that suddenly turn into something else. The draft appears only if the model is slow or broken.
 */
export function SoftGraphic({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const waiting = useRef(false);
  const onWait = useCallback(() => { waiting.current = true; }, []);
  const waited = useCallback(() => waiting.current, []);
  return (
    <GraphicAsset fallback={fallback} waiting={<Waiting onWait={onWait}>{fallback}</Waiting>}>
      <Appear waited={waited}>{children}</Appear>
    </GraphicAsset>
  );
}
