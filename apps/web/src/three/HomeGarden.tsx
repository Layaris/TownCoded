import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { SeasonTheme } from '@towncoded/shared';
import { BACK, FRONT, HALL, type PlanFloor } from './homePlan';
import { Heap, SLABS, STONES, bushShape, flowerShape, slabShape, stoneShape, tuftShape } from './gardenShapes';
import { handGrain } from './handGrain';
import { landMaterial } from './lawn';
import { leafMaterial } from './leafAtlas';
import { treeParts } from './models';
import { townLight } from './townLight';
import { Vox } from './Vox';
import { glowTexture, seeded } from './voxel';

/**
 * What is around a home seen from its rooms: a small garden with a path of slabs up to the door, bushes along the walls, stones, a
 * fence of bamboo and a few trees, that melts into the painted hills. Only looks: nobody walks out there (the door leads to the island).
 * Four draw calls and the trees.
 */
const TAU = Math.PI * 2;
/** The garden lies one step under the floor. */
const LOW = -0.46;

const LAWN: Record<SeasonTheme, string> = { sakura: '#76a657', matsuri: '#6c9d4d', momiji: '#b3a866', yuki: '#e4ebf2' };
const TUFTS: Record<SeasonTheme, string[]> = { sakura: ['#93c468', '#a6d276', '#7fb55c', '#b4d884'], matsuri: ['#94c86c', '#a9d678', '#7fb45e'], momiji: ['#d8c778', '#e6d684', '#c4ae62'], yuki: ['#dfe8ee', '#c9d8dc'] };
const BLOOM: Record<SeasonTheme, string[]> = { sakura: ['#ffd0e0', '#fff3f7', '#ffe08a', '#c9b8ff'], matsuri: ['#8fa8ff', '#ffffff', '#ffb0c8'], momiji: ['#e2703a', '#f0a64b'], yuki: [] };
const BUSH: Record<SeasonTheme, string[]> = { sakura: ['#6fa254', '#86b45e', '#d98aa8'], matsuri: ['#5f9a4c', '#7bae58', '#7f97d8'], momiji: ['#c8693a', '#b98a3c', '#8d9a4a'], yuki: ['#dbe6ec', '#c4d3da'] };

/** A cane of bamboo standing on y = 0, one tall and one wide: a tube with its knots. */
const cane = (() => {
  let made: THREE.BufferGeometry | null = null;
  return () => {
    if (made) return made;
    const knots = 3, at: [number, number][] = [], tone: number[] = [];
    for (let i = 0; i <= knots; i++) {
      const y = i / knots;
      if (i) { at.push([0.46, y - 0.012]); tone.push(0.86); }
      at.push([0.56, y]);
      tone.push(0.6);
      if (i < knots) { at.push([0.46, y + 0.012]); tone.push(1.06); }
    }
    at.push([0.001, 1]);
    tone.push(0.8);
    const g = new THREE.LatheGeometry(at.map(([x, y]) => new THREE.Vector2(x, y)), 7), color = new Float32Array(g.attributes.position!.count * 3);
    for (let i = 0; i < color.length / 3; i++) color.fill(tone[i % at.length]!, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    return made = g;
  };
})();

/** Grass is lit like the ground it stands on, or half of its blades would be dark. */
const blades = (() => {
  let made: THREE.BufferGeometry | null = null;
  return () => {
    if (made) return made;
    made = tuftShape(5).clone();
    const n = made.attributes.normal!;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return made;
  };
})();

/** A lawn that thins out to nothing: rings of points around the house, clear at the last ones. */
function lawnShape(half: number, deep: number, tint: string) {
  const around = 56, rows = 12, at: number[] = [], color: number[] = [], uv: number[] = [], index: number[] = [], c = new THREE.Color(tint);
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= around; i++) {
    const k = r / rows, a = (i / around) * TAU, uneven = 1 + 0.05 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11);
    at.push(Math.cos(a) * half * k * uneven, -0.5 * Math.max(0, k - 0.72) ** 2, Math.sin(a) * deep * k * uneven);
    color.push(c.r, c.g, c.b, 1 - THREE.MathUtils.smoothstep(k, 0.62, 0.98));
    uv.push(1, 1);
    if (r && i) {
      const w = around + 1, p = r * w + i;
      index.push(p - w - 1, p - w, p, p - w - 1, p, p - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function HomeGarden({ f, door, season, night, lite }: { f: PlanFloor; door: number; season: SeasonTheme; night: boolean; lite: boolean }) {
  const snowy = season === 'yuki', x = (f.x0 + f.x1) / 2, wide = (f.x1 - f.x0) / 2, path = door - x;
  const made = useMemo(() => {
    const random = seeded(`garden:${wide.toFixed(1)}`), o = new THREE.Object3D(), heap = new Heap(), leaves: { at: THREE.Matrix4; tint: string }[] = [];
    // Everything is counted from the middle of the house: its front edge is `front`, its back wall `back`.
    const front = FRONT + HALL + 0.25, back = BACK - 0.35, half = wide + 13, deep = 19;
    const put = (px: number, y: number, pz: number, sx: number, sy = sx, sz = sx, yaw = random() * TAU, lean = 0) => {
      o.position.set(px, y, pz);
      o.rotation.set(lean, yaw, lean * 0.6);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      return o.matrix;
    };
    const indoors = (px: number, pz: number, by = 0) => Math.abs(px) < wide + by && pz > back - by && pz < front + by;
    const onPath = (px: number, pz: number, by = 0) => pz > front && Math.abs(px - path - Math.sin((pz - front) * 0.45) * 0.5) < 0.95 + by;
    // The path: slabs that wander a little.
    for (let i = 0; i < 9; i++) {
      const z = front + 2.35 + i * 1.12, px = path + Math.sin((z - front) * 0.45) * 0.5 + (i % 2 ? 0.2 : -0.2);
      heap.add(slabShape(i % SLABS, true, snowy), put(px, -0.03, z, 0.62 + random() * 0.1, 0.09, 0.5 + random() * 0.08), i % 3 ? '#b9b8ae' : '#a9aaa2');
    }
    // Stones where the posts of the house stand, and a few larger ones in company.
    for (let i = 0; i < wide * 2.2; i++) {
      const px = -wide + ((i + random() * 0.5) / (wide * 2.2)) * wide * 2;
      if (!onPath(px, front + 0.3, 1)) heap.add(stoneShape(i % STONES, false, snowy), put(px, 0.02, front + 0.12 + random() * 0.18, 0.2 + random() * 0.14, 0.15 + random() * 0.08), i % 2 ? '#a3a39a' : '#8f918b');
    }
    const rocks: [number, number, number][] = [[path + 3.3, front + 2.7, 0.62], [path + 4.1, front + 3.2, 0.4], [path + 2.9, front + 3.5, 0.3], [path - 2.7, front + 4.9, 0.5], [path - 3.4, front + 4.5, 0.32], [-wide - 2.6, 1.5, 0.7], [-wide - 3.3, 2.4, 0.42], [wide + 2.4, 3.4, 0.66], [wide + 3.2, 2.7, 0.4]];
    rocks.forEach(([px, pz, s], i) => heap.add(stoneShape(i % STONES, true, snowy), put(px, s * 0.22, pz, s, s * 0.82), i % 2 ? '#9d9c93' : '#8c8f8a'));
    // Grass, thicker near the walls and around the stones; flowers here and there.
    const tufts = TUFTS[season], bloom = BLOOM[season];
    for (let i = 0; i < (lite ? 600 : 2400) * (snowy ? 0.35 : 1); i++) {
      const a = random() * TAU, r = 0.3 + 0.52 * Math.sqrt(random()), px = Math.cos(a) * half * r, pz = Math.sin(a) * deep * r;
      if (indoors(px, pz, 0.15) || onPath(px, pz, 0.05)) continue;
      const tall = 0.1 + random() ** 2 * 0.24;
      heap.add(blades(), put(px, 0, pz, tall * 1.3, tall), tufts[i % tufts.length]!);
      if (bloom.length && i % 11 === 0) heap.add(flowerShape(), put(px + 0.1, tall * 0.8, pz + 0.08, 0.2, 0.2, 0.2, random() * TAU, 0.2), bloom[i % bloom.length]!);
    }
    // A fence of bamboo around it all, open where the path goes out.
    const fx = wide + 6.2, z0 = back - 4.2, z1 = front + 9.5, green = snowy ? ['#c3cbb4', '#b2bca4'] : ['#b8b06a', '#a7a35c', '#c6bd7a'];
    const side = (ax: number, az: number, bx: number, bz: number) => {
      const long = Math.hypot(bx - ax, bz - az), n = Math.round(long / 0.62), yaw = Math.atan2(bx - ax, bz - az);
      for (let i = 0; i <= n; i++) {
        const k = i / n, post = i % 5 === 0;
        heap.add(cane(), put(ax + (bx - ax) * k, -0.05, az + (bz - az) * k, post ? 0.15 : 0.085, post ? 1.32 : 1.08 + (i % 2) * 0.09, post ? 0.15 : 0.085), post ? '#7a5a3c' : green[i % green.length]!);
      }
      for (const y of [0.3, 0.72, 1.02]) {
        o.position.set(ax, y, az);
        o.rotation.set(Math.PI / 2, 0, -yaw, 'YXZ');
        o.rotation.set(Math.PI / 2, yaw, 0, 'YXZ');
        o.scale.set(0.075, long, 0.075);
        o.updateMatrix();
        heap.add(cane(), o.matrix, green[1]!);
        o.rotation.order = 'XYZ';
      }
    };
    side(-fx, z0, fx, z0);
    side(-fx, z0, -fx, z1);
    side(fx, z0, fx, z1);
    side(-fx, z1, path - 1.3, z1);
    side(path + 1.3, z1, fx, z1);
    // Bushes: against the walls and in the corners.
    const bush = (px: number, pz: number, s: number, i: number) => leaves.push({ at: put(px, s * 0.52, pz, s, s * 0.82, s).clone(), tint: BUSH[season][i % BUSH[season].length]! });
    for (let i = 0; i < 6; i++) bush(-wide - 0.75 - random() * 0.4, back + 1 + i * 1.7, 0.5 + random() * 0.28, i);
    for (let i = 0; i < 6; i++) bush(wide + 0.75 + random() * 0.4, back + 1 + i * 1.7, 0.5 + random() * 0.28, i + 1);
    for (const [i, px] of [path + 2.5, path + 3.4, wide - 0.8, wide - 2.1, path - 2.4].entries()) bush(px, front + 0.95 + random() * 0.35, 0.42 + random() * 0.2, i);
    for (let i = 0; i < 9; i++) bush(-fx + 1 + random() * 1.4 + (i % 2) * (fx * 2 - 3), z0 + 1 + (i / 9) * (z1 - z0 - 1), 0.55 + random() * 0.5, i);
    const lawn = lawnShape(half, deep, LAWN[season]), land = landMaterial(null, snowy, undefined, season);
    land.transparent = true;
    // Night outside is deeper than in the lit rooms.
    const dusk = night ? '#a0add2' : '#ffffff';
    land.color.set(dusk);
    const bushes = new THREE.InstancedMesh(bushShape(), leafMaterial(), leaves.length), tint = new THREE.Color();
    leaves.forEach((l, i) => { bushes.setMatrixAt(i, l.at); bushes.setColorAt(i, tint.set(l.tint).multiply(land.color)); });
    bushes.receiveShadow = true;
    bushes.raycast = () => {};
    // Cherries only when they bloom: maples in autumn, pines under the snow.
    const own = snowy ? 'pine' : season === 'sakura' ? 'sakura' : 'round';
    const trees = ([[-wide - 4.3, back - 1.6, 2.5, own], [wide + 4.1, back - 1.2, 2.7, 'round'], [wide + 4.4, front + 5.6, 2.1, own], [-wide - 4.5, front + 6.4, 2.2, 'pine'], [0, back - 3, 2.6, 'pine']] as const).slice(0, lite ? 3 : 5);
    const paint = new THREE.MeshStandardMaterial({ color: dusk, vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    paint.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
      handGrain(shader);
      townLight(shader);
    };
    paint.customProgramCacheKey = () => 'home-garden';
    return { heap: heap.build(), lawn, land, bushes, trees, paint };
  }, [wide, path, season, snowy, night, lite]);
  useEffect(() => () => {
    made.heap.dispose();
    made.lawn.dispose();
    made.land.dispose();
    made.paint.dispose();
    made.bushes.dispose();
  }, [made]);
  return (
    <group name="Home garden" position={[x, LOW, f.z]}>
      <mesh geometry={made.lawn} material={made.land} receiveShadow renderOrder={-1} raycast={() => null} />
      <mesh geometry={made.heap} material={made.paint} receiveShadow castShadow raycast={() => null} />
      <primitive object={made.bushes} />
      {/* The two lamps of the step light the grass. */}
      {night && [-1.5, 1.5].map((s) => (
        <mesh key={s} position={[path + s * 1.25, 0.05, FRONT + HALL + 1.5]} rotation-x={-Math.PI / 2} scale={5} raycast={() => null}>
          <planeGeometry />
          <meshBasicMaterial map={glowTexture()} color="#ffa94f" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      {made.trees.map(([tx, tz, s, kind], i) => <Vox key={i} model={`tree:${kind}:${season}`} parts={() => treeParts(kind, season, 'medium')} position={[tx, 0, tz]} scale={s} rotation={[0, i * 1.9, 0]} />)}
    </group>
  );
}
