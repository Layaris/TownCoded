import { townNow } from '../townClock';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DOCK_ANGLE, ISLAND_R } from './layout';
import { type Part, glowTexture, seeded } from './voxel';
import { Vox } from './Vox';
import { Landmark } from './Landmarks';
import { LanternPool } from './MachiyaLight';
import { detailedGraphics } from './graphics';
import { useReducedMotion } from './useReducedMotion';

// ---------------------------------------------------------------------------
// Rainbow: in daylight while it rains where the viewer is.

const RAINBOW_VERTEX = `
  varying vec2 arcPosition;
  void main() {
    arcPosition = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAINBOW_FRAGMENT = `
  varying vec2 arcPosition;
  void main() {
    float radius = length(arcPosition);
    float band = clamp((radius - 41.0) / 7.0, 0.0, 1.0);
    vec3 offset = (vec3(band) - vec3(0.84, 0.54, 0.23)) / vec3(0.23, 0.23, 0.24);
    vec3 spectrum = exp(-offset * offset);
    spectrum.r += 0.32 * exp(-20.0 * band * band);
    float edges = smoothstep(0.0, 0.22, band) * (1.0 - smoothstep(0.78, 1.0, band));
    float ends = smoothstep(0.10, 0.56, arcPosition.y / radius);
    gl_FragColor = vec4(0.14 + 0.72 * spectrum, 0.32 * edges * ends);
    #include <colorspace_fragment>
  }
`;

export function Rainbow() {
  return (
    <mesh name="Rain rainbow" position={[-35, -44, -55]} rotation={[0, .57, 0]} raycast={() => {}}>
      <ringGeometry args={[41, 48, 96, 1, 0, Math.PI]} />
      <shaderMaterial vertexShader={RAINBOW_VERTEX} fragmentShader={RAINBOW_FRAGMENT}
        side={THREE.DoubleSide} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Wish lanterns: they rise slowly over a day; tap one to read the wish (signed-in humans only).

const lanternParts = (): Part[] => [
  [-1.2, 0, -1.2, 2.4, 3.4, 2.4, '#e8553a'],
  [-1.5, 3.4, -1.5, 3, 0.5, 3, '#5a2a1a'],
  [-1.5, -0.5, -1.5, 3, 0.5, 3, '#5a2a1a'],
  [-0.4, -1.2, -0.4, 0.8, 0.7, 0.8, '#ffcf7a'],
];

export function Lanterns({ items, night, onPick }: { items: { id: number; at: number }[]; night: number; onPick: (id: number) => void }) {
  return (
    <group>
      {items.map((l) => (
        <FloatingLantern key={l.id} id={l.id} at={l.at} night={night} onPick={onPick} />
      ))}
    </group>
  );
}

function FloatingLantern({ id, at, night, onPick }: { id: number; at: number; night: number; onPick: (id: number) => void }) {
  const ref = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  const seed = useMemo(() => {
    const r = seeded(`lantern-${id}`);
    return { a: r() * Math.PI * 2, r: 4 + r() * 11, phase: r() * 10, speed: 0.04 + r() * 0.05 };
  }, [id]);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const ageH = Math.max(0, (townNow() - at) / 3_600_000);
    // Rises from just above the roofs to high over the island in its first hours, then drifts.
    const y = 5 + Math.min(ageH, 6) * 1.6 + Math.sin(t * 0.6 + seed.phase) * 0.4;
    const a = seed.a + t * seed.speed * 0.2;
    g.position.set(Math.cos(a) * seed.r, y, Math.sin(a) * seed.r);
    g.rotation.y = t * 0.3 + seed.phase;
  });
  return (
    <group ref={ref} name={`wish-lantern:${id}`}>
      <group scale={2.2}>
        <Landmark id="wish_lantern" night={night}
          fallback={<Vox original model="lantern-wish" parts={lanternParts} castShadow={false} />} />
      </group>
      <sprite position={[0, .50, 0]} scale={[2.3, 2.3, 1]} raycast={() => {}}>
        <spriteMaterial map={glowTexture()} color="#ffc08c" transparent opacity={.18 + night * .50} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh
        position={[0, 0.45, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onPick(id);
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[1.6, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Sky ferry: a small flying boat that comes in, rests at the island edge, and leaves again (same rhythm for everyone).

import { FERRY_CYCLE } from './ferry';
const ferryParts = (): Part[] => [
  [-10, 0, -3, 20, 2, 6, '#6b3f22'],
  [-12, 2, -4, 24, 3, 8, '#8a5a3a'],
  [12, 3, -2, 3, 2, 4, '#8a5a3a'],
  [-12, 5, -4, 24, 0.6, 0.6, '#c99a5b'],
  [-12, 5, 3.4, 24, 0.6, 0.6, '#c99a5b'],
  [-9, 5, -3, 6, 4, 6, '#c2185b'],
  [-10, 9, -4, 8, 1, 8, '#3a2a4a'],
  [2, 5, -0.5, 1, 22, 1, '#5a3a1a'],
  [1.4, 10, -6, 0.6, 11, 12, '#f6efe0'],
  [1.1, 13, -2.5, 0.4, 5, 5, '#e0453a'],
  [-13.5, 5, -1, 2, 3, 2, '#ffcf7a'],
  [-4, 3, -9, 8, 0.8, 5, '#f2e4c8'],
  [-4, 3, 4, 8, 0.8, 5, '#f2e4c8'],
  [6, 5, -1, 2, 2, 2, '#ffd8b0'],
  [6, 7, -1.2, 2.2, 1, 2.4, '#2a2238'],
];

const dockX = Math.cos(DOCK_ANGLE);
const dockZ = Math.sin(DOCK_ANGLE);
const classicDock = new THREE.Vector3(Math.cos(205 * Math.PI / 180) * (ISLAND_R + 4), .5, Math.sin(205 * Math.PI / 180) * (ISLAND_R + 4));

const ahead = new THREE.Vector3();
/** Where the boat is: it comes down turning around the island, never over it, where it would go through the great tree and hide who walks. */
export function ferryAt(dock: THREE.Vector3, phase: number, out: THREE.Vector3) {
  const coming = phase < 35, far = coming ? 1 - phase / 35 : Math.max(0, phase - 65) / 35, k = far * far;
  const a = Math.atan2(dock.z, dock.x) + (coming ? -2.5 : 1.8) * k, near = Math.hypot(dock.x, dock.z), d = near + (105 - near) * k;
  return out.set(Math.cos(a) * d, dock.y + (coming ? 23 : 27) * k, Math.sin(a) * d);
}

export function SkyFerry({ night, reach, snowy }: { night: number; reach: number; snowy: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  const { dock, moored, pos } = useMemo(() => {
    const r = reach + 5.2;
    const dock = detailedGraphics ? new THREE.Vector3(r * dockX, -.83, r * dockZ) : classicDock;
    return {
      dock, pos: new THREE.Vector3(),
      moored: Math.atan2(dock.x, dock.z) - Math.PI / 2 + .10,
    };
  }, [reach]);

  useFrame(({ clock }) => {
    const boat = ref.current;
    if (!boat) return;
    const phase = (townNow() / 1000) % FERRY_CYCLE;
    boat.visible = phase < 100 && (!reducedMotion || (phase >= 35 && phase < 65));
    if (!boat.visible) return;
    let heading = moored;
    let sway = 0;
    if (phase < 35) sway = 1 - phase / 35;
    else if (phase >= 65) sway = (phase - 65) / 35;
    ferryAt(dock, phase, pos);
    if (sway) {
      // The bow follows the way; alongside the pier it turns to it.
      const next = ferryAt(dock, phase + .1, ahead);
      heading = angleBetween(moored, Math.atan2(next.x - pos.x, next.z - pos.z), THREE.MathUtils.smoothstep(sway, 0, .3));
    }
    const t = clock.elapsedTime;
    boat.position.set(pos.x, pos.y + (reducedMotion ? 0 : Math.sin(t * 1.29) * .12), pos.z);
    boat.rotation.set(reducedMotion ? 0 : Math.sin(t * 1.06) * (.015 + sway * .047), heading, 0);
  });

  return (
    <>
      {detailedGraphics && (
        <group position={[(reach - .71) * dockX, -.055, (reach - .71) * dockZ]}
          rotation-y={Math.atan2(dockX, dockZ)}>
          <Landmark id="ferry_pier" fallback={null} night={night} snowy={snowy} />
          <LanternPool at={[0, .151, .35]} night={night} width={1.69} strength={.62} />
        </group>
      )}
      <group ref={ref} name="Sky ferry" visible={false}>
        {/* The bow points along local +X. The flight heading aims +Z. */}
        <group rotation-y={-Math.PI / 2} scale={2}>
          <Landmark id="ferry" night={night} snowy={snowy}
            fallback={<Vox original model="sky-ferry" parts={ferryParts} />} />
          <sprite position={[-1.432, .91, 0]} scale={[1.75, 1.75, 1]} raycast={() => {}}>
            <spriteMaterial map={glowTexture()} color="#ffd59e" transparent opacity={.07 + night * .51} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      </group>
    </>
  );
}

function angleBetween(from: number, to: number, weight: number) {
  const difference = to - from;
  return from + Math.atan2(Math.sin(difference), Math.cos(difference)) * weight;
}
