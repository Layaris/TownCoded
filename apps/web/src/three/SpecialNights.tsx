import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ISLAND_R } from './layout';
import { type Part, glowTexture, seeded } from './voxel';
import { Vox } from './Vox';

// ---------------------------------------------------------------------------
// Shooting stars: one at a time, every 25-45 s while it is deep night for the viewer. Tap one to make a wish.

export function ShootingStars({ active, onCatch }: { active: boolean; onCatch: () => void }) {
  const group = useRef<THREE.Group>(null);
  const trail = useRef<THREE.Mesh>(null);
  const st = useRef({ next: 8, start: -1, from: new THREE.Vector3(), dir: new THREE.Vector3(), caught: false });
  const [, force] = useState(0);
  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const s = st.current;
    if (s.start < 0) {
      g.visible = false;
      if (active && t > s.next) {
        // Across the sky behind the island, as seen from the default camera.
        s.from.set(-70 + Math.random() * 50, 42 + Math.random() * 14, -30 - Math.random() * 40);
        s.dir.set(40 + Math.random() * 20, -14 - Math.random() * 8, 20 + Math.random() * 15);
        s.start = t;
        s.caught = false;
        force((n) => n + 1);
      }
      return;
    }
    const k = (t - s.start) / 3.2;
    if (k >= 1 || s.caught) {
      s.start = -1;
      s.next = t + 25 + Math.random() * 20;
      return;
    }
    g.visible = true;
    g.position.copy(s.from).addScaledVector(s.dir, k);
    g.lookAt(g.position.clone().add(s.dir));
    if (trail.current) (trail.current.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.9;
  });
  return (
    <group ref={group} visible={false}>
      <mesh ref={trail} position={[0, 0, -3]}>
        <boxGeometry args={[0.25, 0.25, 6]} />
        <meshBasicMaterial color="#fff8d6" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <sprite scale={[3, 3, 1]}>
        <spriteMaterial map={glowTexture()} color="#fff3b0" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {/* A generous invisible target, so a finger can catch it on a phone. */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          if (st.current.caught) return;
          st.current.caught = true;
          onCatch();
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[6, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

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
  const seed = useMemo(() => {
    const r = seeded(`lantern-${id}`);
    return { a: r() * Math.PI * 2, r: 4 + r() * 11, phase: r() * 10, speed: 0.04 + r() * 0.05 };
  }, [id]);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const ageH = Math.max(0, (Date.now() - at) / 3_600_000);
    // Rises from just above the roofs to high over the island in its first hours, then drifts.
    const y = 5 + Math.min(ageH, 6) * 1.6 + Math.sin(t * 0.6 + seed.phase) * 0.4;
    const a = seed.a + t * seed.speed * 0.2;
    g.position.set(Math.cos(a) * seed.r, y, Math.sin(a) * seed.r);
    g.rotation.y = t * 0.3 + seed.phase;
  });
  return (
    <group ref={ref}>
      <Vox model="lantern-wish" parts={lanternParts} castShadow={false} scale={2.2} />
      <sprite position={[0, 0.45, 0]} scale={[2.6, 2.6, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffb35c" transparent opacity={0.25 + night * 0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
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

const FERRY_CYCLE = 150;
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

const DOCK = (() => {
  const a = (205 * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * (ISLAND_R + 4), 0.5, Math.sin(a) * (ISLAND_R + 4));
})();
const FROM = new THREE.Vector3(95, 22, -35);
const TO = new THREE.Vector3(-30, 26, 95);
const tmp = new THREE.Vector3();
const ease = (k: number) => 1 - (1 - k) * (1 - k);

export function SkyFerry({ night }: { night: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const c = (Date.now() / 1000) % FERRY_CYCLE;
    const bob = Math.sin(state.clock.elapsedTime * 1.3) * 0.25;
    if (c < 35) {
      tmp.lerpVectors(FROM, DOCK, ease(c / 35));
      g.lookAt(DOCK.x, g.position.y, DOCK.z);
    } else if (c < 65) {
      tmp.copy(DOCK);
    } else if (c < 100) {
      const k = (c - 65) / 35;
      tmp.lerpVectors(DOCK, TO, k * k);
      g.lookAt(TO.x, g.position.y, TO.z);
    } else {
      g.visible = false;
      return;
    }
    g.visible = true;
    g.position.set(tmp.x, tmp.y + bob, tmp.z);
  });
  return (
    <group ref={ref} visible={false}>
      {/* The model's bow points along +x; lookAt aims +z, so turn it. */}
      <group rotation={[0, -Math.PI / 2, 0]} scale={2}>
        <Vox model="sky-ferry" parts={ferryParts} />
        <sprite position={[-1.6, 0.8, 0]} scale={[3, 3, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffcf7a" transparent opacity={0.2 + night * 0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
    </group>
  );
}

