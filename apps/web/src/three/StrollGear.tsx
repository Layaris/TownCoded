import type { RefObject } from 'react';
import * as THREE from 'three';
import { gearShape } from './gearShapes';
import { paintMaterial } from './painted';

/** What a spirit wears to walk on the island (shoes, feathers, fan, umbrella, cloud): one mesh each, shapes in gearShapes.ts. */
function Piece({ name, shadow = true }: { name: string; shadow?: boolean }) {
  const geometry = gearShape(name);
  return geometry && <mesh geometry={geometry} material={paintMaterial()} castShadow={shadow} dispose={null} />;
}

/** A winged shoe under a leg: `ground` is the floor below the hip, `side` where its wing opens (-1 left, 1 right). */
export function Shoe({ id, ground, side }: { id?: string | null; ground: number; side: number }) {
  if (!id) return null;
  return <group position={[0, ground, 0]}><Piece name={`${id}:${side}`} /></group>;
}

/** A feather tied behind the shoulder. */
export function Charm({ id, position }: { id?: string | null; position: [number, number, number] }) {
  if (!id) return null;
  return <group position={position} rotation={[-0.24, Math.PI, 0.52]}><Piece name={id} /></group>;
}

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
        <group ref={closed} position={[0.06, 0.92, -0.36]} rotation={[-0.12, Math.PI, -0.62]}>
          <Piece name="closed" />
        </group>
      )}
      <group ref={open} visible={!!preview} position={[0.36, 0, 0.06]}>
        <Umbrella />
      </group>
    </>
  );
}

export function Umbrella() {
  return <group position={[0, 2.32, 0]}><Piece name="open" /></group>;
}

/** The tengu's fan of leaves. */
export function Fan() {
  return <Piece name="fan" />;
}

/** The flying cloud under the feet, with a tail behind. */
export function Cloud({ id, group }: { id?: string | null; group?: RefObject<THREE.Group | null> }) {
  if (id !== 'cloud_nimbus') return null;
  return <group ref={group} name="Flying cloud"><Piece name="cloud" /></group>;
}
