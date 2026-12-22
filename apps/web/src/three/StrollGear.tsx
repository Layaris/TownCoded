import type { RefObject } from 'react';
import * as THREE from 'three';

/**
 * What a spirit wears to walk on the island (shoes, feathers, fan, umbrella, cloud), drawn in code with a few shared shapes (sizes in tiles).
 * docs/MODELLI-DA-FARE.md asks the graphics AI for the real models.
 */
const thin = { depth: 0.018, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 10 };

/** A feather standing on its quill, `long` tall and `wide` across, a little curved. */
function vane(long: number, wide: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-wide * 0.9, long * 0.2, -wide * 0.75, long * 0.75, wide * 0.18, long);
  s.bezierCurveTo(wide * 0.7, long * 0.72, wide * 0.62, long * 0.22, 0, 0);
  return new THREE.ExtrudeGeometry(s, thin).translate(0, 0, -thin.depth / 2);
}
function sole() {
  const s = new THREE.Shape();
  s.absellipse(0, 0, 0.145, 0.225, 0, Math.PI * 2);
  return new THREE.ExtrudeGeometry(s, { ...thin, depth: 0.045, curveSegments: 18 }).rotateX(Math.PI / 2).translate(0, 0.05, 0.03);
}
const shapes = {
  feather: vane(0.62, 0.17),
  tip: vane(0.25, 0.115).translate(0.018, 0.385, 0),
  plume: vane(0.24, 0.085),
  quill: new THREE.CylinderGeometry(0.009, 0.014, 0.72, 6).translate(0, 0.24, 0),
  bead: new THREE.SphereGeometry(0.036, 12, 10),
  sole: sole(),
  tooth: new THREE.BoxGeometry(0.24, 0.07, 0.055),
  strap: new THREE.TorusGeometry(0.15, 0.022, 8, 18, Math.PI),
};
const paint = (color: string, glow = 0) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, emissive: color, emissiveIntensity: glow });
const looks = {
  waraji_wind: { sole: paint('#d9bd83'), strap: paint('#3fa596'), wing: paint('#e6fff8', 0.22), teeth: false },
  geta_thunder: { sole: paint('#6b4031'), strap: paint('#ffd166', 0.2), wing: paint('#ffdf7e', 0.55), teeth: true },
};
const feathers = {
  charm_crane: { vane: paint('#fbf8f0', 0.08), tip: paint('#28303f') },
  charm_tengu: { vane: paint('#c1272d', 0.18), tip: paint('#241a22') },
};
const ivory = paint('#eadcb9');
const gold = paint('#e9b949', 0.15);

/** A winged shoe under a leg: `ground` is the floor below the hip, `side` where its wing opens (-1 left, 1 right). */
export function Shoe({ id, ground, side }: { id?: string | null; ground: number; side: number }) {
  const look = looks[id as keyof typeof looks];
  if (!look) return null;
  return (
    <group position={[0, ground, 0]}>
      <mesh geometry={shapes.sole} material={look.sole} castShadow />
      {look.teeth && [-0.07, 0.12].map((z) => <mesh key={z} geometry={shapes.tooth} material={look.sole} position={[0, 0.012, z]} />)}
      <mesh geometry={shapes.strap} material={look.strap} position={[0, 0.05, 0.09]} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={shapes.plume} material={look.wing} position={[side * 0.16, 0.08 + i * 0.03, -0.05]} rotation={[-1.05 + i * 0.42, 0, 0]} scale={1 - i * 0.14} />
      ))}
    </group>
  );
}

/** A feather tied behind the shoulder. */
export function Charm({ id, position }: { id?: string | null; position: [number, number, number] }) {
  const look = feathers[id as keyof typeof feathers];
  if (!look) return null;
  return (
    <group position={position} rotation={[-0.24, 0, -0.52]}>
      <mesh geometry={shapes.feather} material={look.vane} castShadow />
      <mesh geometry={shapes.tip} material={look.tip} scale={[1, 1, 1.5]} />
      <mesh geometry={shapes.quill} material={ivory} />
      <mesh geometry={shapes.bead} material={gold} position={[0, -0.05, 0]} />
    </group>
  );
}

const paper = { canopy: new THREE.ConeGeometry(0.98, 0.34, 20, 1, true), band: new THREE.CylinderGeometry(0.62, 0.8, 0.108, 20, 1, true), tip: new THREE.ConeGeometry(0.07, 0.15, 10), pole: new THREE.CylinderGeometry(0.022, 0.022, 1.42, 8), closed: new THREE.ConeGeometry(0.095, 0.95, 12) };
const both = (color: string, glow = 0) => Object.assign(paint(color, glow), { side: THREE.DoubleSide });
const wagasa = { red: both('#cf3f34', 0.08), cream: both('#fbeccb', 0.1), wood: paint('#5a3426') };
const leaf = { green: paint('#3f8f5b', 0.08), dark: paint('#2d6f4a', 0.05) };

/** The fan at the hip or the umbrella on the back. The open umbrella (`open`) is shown only while gliding. */
export function Gadget({ id, open, closed, preview }: { id?: string | null; open?: RefObject<THREE.Group | null>; closed?: RefObject<THREE.Group | null>; preview?: boolean }) {
  if (id === 'fan_tengu')
    return (
      <group position={[0.46, 0.62, -0.12]} rotation={[-0.15, 0.35, -0.55]}>
        <Fan />
      </group>
    );
  if (id !== 'umbrella_paper') return null;
  return (
    <>
      {!preview && (
        <group ref={closed} position={[0.06, 0.92, -0.36]} rotation={[-0.12, 0, 0.62]}>
          <mesh geometry={paper.closed} material={wagasa.red} castShadow />
          <mesh geometry={paper.pole} material={wagasa.wood} position={[0, -0.12, 0]} scale={[1, 0.85, 1]} />
        </group>
      )}
      <group ref={open} visible={!!preview} position={[0.36, 0, 0.06]}>
        <Umbrella />
      </group>
    </>
  );
}

export function Umbrella() {
  return (
    <group position={[0, 2.32, 0]}>
      <mesh geometry={paper.canopy} material={wagasa.red} castShadow />
      <mesh geometry={paper.band} material={wagasa.cream} position={[0, -0.072, 0]} scale={[1.012, 1, 1.012]} />
      <mesh geometry={paper.tip} material={wagasa.wood} position={[0, 0.2, 0]} />
      <mesh geometry={paper.pole} material={wagasa.wood} position={[0, -0.56, 0]} />
    </group>
  );
}

/** The tengu's fan of leaves. */
export function Fan() {
  return (
    <group>
      {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={shapes.feather} material={i % 2 ? leaf.dark : leaf.green} position={[0, 0.02, (i % 2) * 0.012]} rotation={[0, 0, -i * 0.36]} scale={[1, 0.95 - Math.abs(i) * 0.07, 1]} castShadow />
      ))}
      <mesh geometry={shapes.quill} material={ivory} position={[0, -0.32, 0]} scale={[2, 0.55, 2]} />
      <mesh geometry={shapes.bead} material={gold} scale={1.7} />
    </group>
  );
}

const puff = new THREE.IcosahedronGeometry(1, 2);
const mist = { white: paint('#fff8e6', 0.22), warm: paint('#ffe0a0', 0.25) };
const PUFFS: [number, number, number, number, 'white' | 'warm'][] = [
  [0, 0, 0.05, 0.44, 'white'], [-0.42, -0.02, 0.12, 0.33, 'white'], [0.42, -0.02, 0.1, 0.34, 'white'], [0.05, -0.04, 0.46, 0.32, 'warm'], [-0.28, 0.01, -0.36, 0.33, 'warm'],
  [0.3, 0, -0.38, 0.31, 'white'], [0, -0.03, -0.68, 0.25, 'white'], [0.1, 0.02, -0.98, 0.16, 'warm'], [0, 0.05, -1.2, 0.09, 'white'],
];

/** The flying cloud under the feet, with a tail behind. */
export function Cloud({ id, group }: { id?: string | null; group?: RefObject<THREE.Group | null> }) {
  if (id !== 'cloud_nimbus') return null;
  return (
    <group ref={group} name="Flying cloud">
      {PUFFS.map(([x, y, z, r, color], i) => (
        <mesh key={i} geometry={puff} material={mist[color]} position={[x, y, z]} scale={[r, r * 0.62, r]} castShadow />
      ))}
    </group>
  );
}
