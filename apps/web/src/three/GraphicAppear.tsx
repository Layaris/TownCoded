import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Box3, PlaneGeometry, ShaderMaterial, Vector3, type Group, type Mesh } from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { noiseTexture } from './townLight';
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
  return late ? <Mist>{children}</Mist> : null;
}

/** Where a slow model is about to be stands a small cloud as big as its draft: never the old blocks. One square that looks at the eye. */
const cloud = new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { clock: { value: 0 }, grain: { value: null } },
  vertexShader: `varying vec2 at; varying float own;
    void main() {
      at = position.xy * 2.; own = modelMatrix[3].x * .37 + modelMatrix[3].z * .71;
      vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * c;
    }`,
  fragmentShader: `varying vec2 at; varying float own; uniform float clock; uniform sampler2D grain;
    void main() {
      vec2 p = at * vec2(.19, .15) + own; float a = texture2D(grain, p + vec2(clock * .012, -clock * .035)).r, b = texture2D(grain, p * 2.6 - vec2(clock * .03, clock * .06)).g;
      float puff = smoothstep(1., .25, length(at) + (a - .5) * .9), thick = puff * (.30 + .55 * smoothstep(.35, .75, a * .6 + b * .4));
      gl_FragColor = vec4(mix(vec3(.80, .87, .98), vec3(1., .985, .96), b), thick * .72);
    }`,
});
const square = new PlaneGeometry(1, 1), box = new Box3(), middle = new Vector3(), size = new Vector3(), scale = new Vector3();
function Mist({ children }: { children: ReactNode }) {
  const draft = useRef<Group>(null), puff = useRef<Mesh>(null);
  useLayoutEffect(() => {
    const node = draft.current!, own = puff.current!;
    node.updateWorldMatrix(true, true);
    box.setFromObject(node);
    node.visible = false;
    own.visible = !box.isEmpty();
    if (!own.visible) return;
    box.getSize(size);
    node.getWorldScale(scale);
    own.position.copy(node.worldToLocal(box.getCenter(middle)));
    own.scale.set((Math.max(size.x, size.z) * 1.25) / scale.x, (size.y * 1.3) / scale.y, 1);
    cloud.uniforms.grain!.value ??= noiseTexture();
  }, []);
  useFrame((state) => { cloud.uniforms.clock!.value = state.clock.elapsedTime; });
  return <><group ref={draft}>{children}</group><mesh ref={puff} geometry={square} material={cloud} dispose={null} raycast={() => null} /></>;
}

/**
 * A model that comes from the network. Its place stays empty for a moment, then the model grows out of the ground:
 * no more voxel drafts that suddenly turn into something else. If the model is slow a small cloud stands there; the draft
 * itself appears only if the model is broken.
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
