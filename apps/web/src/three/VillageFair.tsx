import { Suspense, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { fairLevel, LANTERN_PALETTES, type FairView } from '@towncoded/shared';
import { Creature } from './Creature';
import { creatureFor } from './creature';
import { BENCHES, FAIR_Z, MEMORY_STONE, PLAZA_LIGHTS } from './layout';
import { pour, pouredMaterial, pouredShine, usePour, type PourSpot } from './poured';
import { useReducedMotion } from './useReducedMotion';

export const seats = BENCHES;
const TRADES = ['code', 'research', 'data', 'design', 'ops', 'writing', 'other'] as const;
type Trade = (typeof TRADES)[number];
/** The crystals of the great cherry: one in three has the colour of the island, the others are blossom, water and dusk. */
const GEMS = ['', '#ff9cc6', '#8fdcff', '', '#c3a2ff', '#8fdcff'];
const COMMON = ['lamp', 'wish'] as const;
const FAIR = ['stall', 'pole-0', 'pole-1', 'pole-2', 'garland', 'hanging-0', 'hanging-1', 'hanging-2', 'bench'] as const;
const WORKS = ['stele', 'ring', 'pearl', 'standard'] as const;
type File = (typeof COMMON | typeof FAIR | typeof WORKS)[number] | `seal-${Trade}`;
/** All the files the square may ask for: a test looks for them. */
export const SQUARE_FILES: readonly File[] = [...COMMON, ...FAIR, ...WORKS, ...TRADES.map((t) => `seal-${t}` as const)];

/** How wide the column of the stele is at a height. */
const column = (y: number) => (y < .62 ? T.MathUtils.mapLinear(y, .36, .62, .312, .287) : y < .92 ? T.MathUtils.mapLinear(y, .62, .92, .287, .272) : .3);
const step = new T.Object3D();
function put(x: number, y: number, z: number, yaw = 0, size: number | [number, number, number] = 1): T.Matrix4 {
  step.position.set(x, y, z);
  step.rotation.set(0, yaw, 0);
  if (typeof size === 'number') step.scale.setScalar(size);
  else step.scale.set(...size);
  step.updateMatrix();
  return step.matrix.clone();
}

/**
 * Everything that stands in the great square: the stall of the fair with its host, garlands, lanterns in the tree, benches, stele of
 * the works, lamps of the path, crystals of the spirit of the tree. Three meshes: the front, the tree, the ground around it.
 */
export function VillageSquare({ fair, works, night, accent, trade, wishes, treeSize, snowy }: {
  fair?: FairView; works: number; night: number; accent: string; trade: string; wishes: number; treeSize: number; snowy: boolean;
}) {
  const seal = `seal-${TRADES.includes(trade as Trade) ? (trade as Trade) : 'other'}` as const, host = fair?.host, built = works > 0;
  const files = useMemo<File[]>(() => [...COMMON, ...(host ? [...FAIR, ...(built ? [...WORKS, seal] : [])] : [])], [host, built, seal]);
  const piece = usePour('piazza', files);
  const level = fair ? fairLevel(fair.points) : 0;
  const shapes = useMemo(() => {
    const lights = LANTERN_PALETTES[fair?.palette ?? 'peach'];
    const dyes = { 'dye-a': lights[0]!, 'dye-b': lights[1]!, 'dye-c': lights[2]!, accent, spark: `#${new T.Color(accent).offsetHSL(0, .3, .06).lerp(new T.Color('#fff4fb'), .4).getHexString()}` };
    const front: PourSpot[] = [], tree: PourSpot[] = [], around: PourSpot[] = [], open = snowy ? 0 : undefined;
    const one = (list: PourSpot[], file: File, at: T.Matrix4, snowAbove = open) => void list.push({ piece: piece(file), at, dyes, snowAbove });
    for (const { x, z, ry } of PLAZA_LIGHTS) one(around, 'lamp', put(x, 0, z, ry));
    for (let i = 0; i < wishes; i++) {
      const a = (i * 2 * Math.PI) / wishes;
      tree.push({ piece: piece('wish'), at: put(Math.cos(a) * 2.1 * treeSize, (2 + .32 * Math.cos(3 * a)) * treeSize, Math.sin(a) * 2.1 * treeSize, a), dyes: { ...dyes, spark: GEMS[i % GEMS.length] || dyes.spark } });
    }
    if (fair) {
      // Under the roof it does not snow.
      one(front, 'stall', put(0, 0, FAIR_Z), snowy ? 1.95 : undefined);
      for (const s of [-1, 1]) for (let i = 0; i <= level; i++) {
        const a = (i + 1) * .25 * s;
        one(front, `pole-${(i % 3) as 0 | 1 | 2}`, put(6.42 * Math.sin(a), 0, 6.42 * Math.cos(a), a));
        const b = (i + .5) * .25 * s, near = 6.42 * Math.cos(.125);
        if (i) one(front, 'garland', put(near * Math.sin(b), 1.97, near * Math.cos(b), b));
      }
      for (let i = 0; i < level * 3; i++) {
        const a = (2 * Math.PI * i) / (level * 3);
        one(tree, `hanging-${(i % 3) as 0 | 1 | 2}`, put(Math.sin(a) * 1.69, 3.9 + .18 * Math.sin(a * 3), Math.cos(a) * 1.69, a), undefined);
      }
      for (const p of BENCHES) one(around, 'bench', put(p.x, 0, p.z, p.ry));
      if (works) {
        const { x, z } = MEMORY_STONE;
        one(around, 'stele', put(x, 0, z));
        one(around, seal, put(x, 0, z), undefined);
        for (let i = 0; i < Math.min(8, works); i++) {
          const y = .4 + i * .076, r = column(y) + .004;
          one(around, 'ring', put(x, y, z, 0, [r, .4, r]), undefined);
        }
        for (let i = 0; i < works; i++) {
          const a = (2 * Math.PI * i) / works;
          one(around, 'pearl', put(x + .462 * Math.sin(a), 1.55 + .462 * Math.cos(a), z), undefined);
        }
        for (const side of [-1, 1]) one(around, 'standard', put(x + side * .64, 1.24 + (fair.island % 3) * .19, z, side > 0 ? 0 : Math.PI));
      }
    }
    return [front, tree, around].filter((list) => list.length).map((list) => pour(list));
  }, [piece, host, fair?.palette, fair?.island, level, works, accent, seal, wishes, treeSize, snowy]);
  useEffect(() => () => shapes.forEach((shape) => shape.dispose()), [shapes]);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    pouredShine.value = .22 + night * (still ? .85 : .85 + .08 * Math.sin(clock.elapsedTime * 1.8));
  });
  return (
    <group name="Great square">
      {host && <Suspense fallback={null}><group position={[0, 0, FAIR_Z - .02]}><Creature look={creatureFor(`host:${host}:${accent}`)!} pet={false} castShadow receiveShadow /></group></Suspense>}
      {shapes.map((shape, i) => <mesh key={i} name="Things of the square" geometry={shape} material={pouredMaterial()} castShadow receiveShadow raycast={() => {}} />)}
    </group>
  );
}
