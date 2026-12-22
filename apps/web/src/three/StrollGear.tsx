import * as THREE from 'three';

/**
 * Shoes and feathers for walking on the island, drawn in code with a few shared shapes (sizes in tiles).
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
