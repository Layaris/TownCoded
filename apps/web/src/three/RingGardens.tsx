import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { Color, DoubleSide, Object3D, type InstancedMesh, type Material } from 'three';
import type { RingTheme, SeasonTheme } from '@towncoded/shared';
import { ISLAND_R, PLOT_HALF, RINGS, ringSpot } from './layout';
import { seeded } from './voxel';
import { leafMaterial } from './leafAtlas';
import { bushShape, flowerShape, slabShape, tuftShape } from './gardenShapes';

type Shape = [number, number, number];
type Detail = { at: Shape; scale: Shape; yaw: number; color: string; tilt?: [number, number] };
type Garden = { stones: Detail[]; leaves: Detail[]; flowers: Detail[]; stems: Detail[] };

const sandstone = ['#b9ad92', '#d4c3a3', '#beb89e', '#cbbaa1', '#a3a188'];
const winterStone = ['#a2b0b2', '#c9cbbe', '#acb7ae', '#d7d5c3'];
const plants: Record<SeasonTheme, { leaves: string[]; flowers: string[] }> = {
  sakura: { leaves: ['#4f8f52', '#5f9d50', '#7fae58'], flowers: ['#d69eae', '#e2adbb', '#f4ccbd', '#f2dbca'] },
  matsuri: { leaves: ['#478a4c', '#5b984a', '#7ba950'], flowers: ['#e2be74', '#d8a776', '#b9a4d0', '#e9d899'] },
  momiji: { leaves: ['#7f8a45', '#96883f', '#a3763a'], flowers: ['#cc825f', '#e6ad67', '#c88468', '#cfad75'] },
  yuki: { leaves: ['#819998', '#a0ad9e', '#7a918d'], flowers: ['#e7e7db', '#e3e8e5', '#d8e4e6', '#f0eae2'] },
};
/** On a ring with a character the beds follow it, all year round. */
const themed: Record<RingTheme, { rock: string[]; leaves: string[]; flowers: string[] }> = {
  bamboo: { rock: ['#8f9a84', '#a7ae95', '#7f8c78', '#b3b59b'], leaves: ['#3f6b35', '#557f3c', '#6d9446'], flowers: ['#f3efe0', '#dfe6a8', '#c9d889', '#f7e9ef'] },
  snow: { rock: winterStone, leaves: ['#dfeaf4', '#eef5fb', '#8fb3b4'], flowers: ['#c8414b', '#f4f8fc', '#d9534f', '#ffffff'] },
  volcano: { rock: ['#5a5058', '#6d6169', '#4b424b', '#7c6e72'], leaves: ['#7d2b2b', '#9c3a2c', '#5e2a34'], flowers: ['#ff9a4a', '#ffc861', '#f2693a', '#ffd98a'] },
  sea: { rock: ['#d9ccb4', '#c9bba2', '#e6dcc8', '#b9ad99'], leaves: ['#5f9a70', '#7fb07a', '#4f8a78'], flowers: ['#ff8f86', '#ffd0a8', '#fff2dc', '#ff6f7d'] },
};
const tau = Math.PI * 2;
const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function plantRings(rings: number, seed: string, season: SeasonTheme, paved: boolean, themes?: (RingTheme | null)[]): Garden {
  const stones: Detail[] = [], leaves: Detail[] = [], flowers: Detail[] = [], stems: Detail[] = [];

  RINGS.slice(0, rings).forEach((ring, index) => {
    const theme = themes?.[index];
    const palette = theme ? themed[theme] : plants[season], snow = theme ? theme === 'snow' : season === 'yuki';
    const rock = theme ? themed[theme].rock : snow ? winterStone : sandstone;
    const random = seeded(`${seed}:gardens:${index}`);
    const tint = (colors: readonly string[]) => colors[Math.floor(random() * colors.length)]!;
    function paving(x: number, z: number, width: number, depth: number, yaw: number, height = .085) {
      stones.push({
        // From just under the ground to its top.
        at: [x, ring.y - .02, z], scale: [width, height + .045, depth],
        yaw: yaw + (random() - .5) * .23, color: tint(rock),
      });
    }
    const loop = Math.round(ring.lane * tau / .82);
    for (let i = 0; i < loop; i++) {
      if (!paved && i % 3 === 0) continue;
      const a = i * tau / loop;
      // A stone on each side of the lane, of every size: long ones, small ones, some sunk in the grass.
      for (const side of paved ? [-1, 1] : [i % 2 ? 1 : -1]) {
        const turn = a + (random() - .5) * .30 / ring.lane, distance = ring.lane + side * (.60 + random() * .10);
        paving(Math.cos(turn) * distance, Math.sin(turn) * distance, .12 + random() * .10, .17 + random() * .22, -turn, .02 + random() * .07);
      }
    }

    // Connect the main terrain and each inner ring by following the existing gaps
    // between their lots. The stones straddle the seam and touch the existing loop.
    for (const angle of [38.4, 128.4, 218.4, 308.4]) {
      const a = angle * Math.PI / 180;
      const radialX = Math.cos(a), radialZ = Math.sin(a);
      const from = index === 0 ? ISLAND_R - 1.1 : RINGS[index - 1]!.outer - 1.22;
      for (let d = from; d < ring.lane - .23; d += .57) {
        const offset = (random() - .5) * .14;
        paving(radialX * d - radialZ * offset, radialZ * d + radialX * offset,
          .48 + random() * .17, .314 + random() * .101, -a + Math.PI / 2, .125);
        if (paved) {
          paving(radialX * d - radialZ * .56, radialZ * d + radialX * .56, .19, .26, -a, .092);
          paving(radialX * d + radialZ * .56, radialZ * d - radialX * .56, .19, .26, -a, .092);
        }
      }
    }

    // Public buildings face inward. Lay their terraces on that side only, keeping
    // the door openings and the four corners of every residential lot clear.
    for (const [i, spot] of ring.buildings.entries()) {
      const p = ringSpot(index, spot), c = Math.cos(p.ry), s = Math.sin(p.ry);
      const half = i === 0 ? 1.74 : 1.15;
      const nearest = i === 2 ? 1.59 : 1.37;
      for (let z = nearest; z < ring.radius - ring.lane - .32; z += .47) {
        for (let x = -half; x <= half + .05; x += .49) {
          if (z > nearest + .99 && Math.abs(x) > half * .59) continue;
          paving(p.x + c * x + s * z, p.z - s * x + c * z, .235 + .058 * random(), .223 + .029 * random(), p.ry, .088);
        }
      }
    }

    for (let i = 0; i < ring.spots * 2; i++) {
      const a = .262 + (i + .54) * tau / (ring.spots * 2) + (random() - .5) * .041;
      // Protect the shores of both falls, the ferry pier, and the bridgehead.
      if ([0, .57, 3.98, 3.421].some(gap => angleGap(a, gap) < .13)) continue;
      if ([38.4, 128.4, 218.4, 308.4].some(deg => angleGap(a, deg * Math.PI / 180) < .062) && i % 2 === 0) continue;
      const innerBed = i % 2 === 0;
      const r = innerBed ? ring.lane - 1.24 - random() * .66 : ring.outer - 1.10 - random() * .46;
      if (Math.abs(r - ring.radius) < PLOT_HALF + .66) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const spread = innerBed ? 1.08 : .86;
      const y = ring.y;
      stones.push({
        at: [x, y - .02, z],
        scale: [.29 + random() * .13, .2 + random() * .12, .32 + random() * .17],
        yaw: a, color: tint(rock),
      });
      for (let j = 0; j < (innerBed ? 6 : 4); j++) {
        const t = a + j * 2.4;
        const distance = .33 + random() * spread * .64;
        const xx = x + Math.cos(t) * distance, zz = z + Math.sin(t) * distance;
        const bough = .18 + random() * .24;
        leaves.push({
          at: [xx, y + bough * .48, zz],
          scale: [bough * 1.37, bough * .78, bough], yaw: t, color: tint(palette.leaves),
        });
        if (random() < .77) for (let blossom = 0; blossom < (snow ? 2 : 6); blossom++) {
          const size = (snow ? .064 : .087) + random() * .055;
          const ox = (random() - .5) * bough * 1.37, oz = (random() - .5) * bough * 1.28;
          // On the skin of the bush, looking out of it.
          const h = bough * (.48 + .84 * Math.sqrt(Math.max(.1, 1 - (ox / (bough * 1.4)) ** 2 - (oz / bough) ** 2 * .5)));
          flowers.push({
            at: [xx + ox, y + h, zz + oz], scale: [size * 1.55, size * 1.6, size * 1.55],
            yaw: random() * tau, color: tint(palette.flowers), tilt: [oz * 3.4, -ox * 2.6],
          });
        }
        if (!snow && j % 2 === 0) {
          const h = .22 + random() * .25;
          stems.push({
            at: [xx - .22 * Math.sin(t), y - .01, zz - .22 * Math.cos(t)],
            scale: [.3, h, .3], yaw: t, color: tint(palette.leaves),
          });
        }
      }
    }
  });
  return { stones, leaves, flowers, stems };
}

function GardenBatch({ name, shapes, children, material }: { name: string; shapes: Detail[]; children: ReactNode; material?: Material }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const pose = new Object3D(), tint = new Color();
    for (const [i, { at, scale, yaw, color, tilt }] of shapes.entries()) {
      pose.position.fromArray(at);
      pose.rotation.set(tilt?.[0] ?? 0, yaw, tilt?.[1] ?? 0);
      pose.scale.fromArray(scale);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, tint.set(color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [shapes]);
  if (!shapes.length) return null;
  return (
    <instancedMesh ref={ref} name={name} args={[undefined, undefined, shapes.length]} raycast={() => {}} receiveShadow>
      {children}
      {material ? <primitive object={material} attach="material" /> : <meshStandardMaterial vertexColors side={DoubleSide} roughness={.88} />}
    </instancedMesh>
  );
}

export function RingGardens({ rings, themes, season, seed, paved }: { rings: number; themes?: (RingTheme | null)[]; season: SeasonTheme; seed: string; paved: boolean }) {
  const look = themes?.join();
  const { stones, leaves, flowers, stems } = useMemo(() => plantRings(rings, seed, season, paved, themes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rings, seed, season, paved, look]);
  const slab = slabShape(5);
  return (
    <group name="Giardini degli anelli">
      <GardenBatch name="Sentieri dei quartieri" shapes={stones}>
        <primitive object={slab} attach="geometry" />
      </GardenBatch>
      <GardenBatch name="Cespugli dei quartieri" shapes={leaves} material={leafMaterial()}>
        <primitive object={bushShape()} attach="geometry" />
      </GardenBatch>
      <GardenBatch name="Fiori dei quartieri" shapes={flowers}>
        <primitive object={flowerShape()} attach="geometry" />
      </GardenBatch>
      <GardenBatch name="Erbe lungo i sentieri" shapes={stems}>
        <primitive object={tuftShape()} attach="geometry" />
      </GardenBatch>
    </group>
  );
}
