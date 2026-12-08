import { Color, Vector3 } from 'three';
import { SpiritEffectMesh } from './SpiritEffectMesh';

const warm = new Color('#d16b49');
const amber = new Color('#e9a35f');
const gold = new Color('#f4c458');
const indigo = new Color('#9da9eb');
const white = new Color('#fff5c7');
const ink = new Color('#292a40');

function leaf(mesh: SpiritEffectMesh) {
  const outline = [
    [-.046, -.089], [-.042, -.040], [-.092, -.050], [-.125, -.018], [-.074, -.010],
    [-.134, .061], [-.064, .039], [-.069, .094], [-.034, .081], [-.002, .144],
    [.028, .082], [.066, .100], [.063, .036], [.126, .061], [.084, .002],
    [.113, -.020], [.060, -.045], [.039, -.034], [.023, -.085],
  ] as const;
  const mid: [number, number, number] = [-.004, .012, -.015];
  const rim = outline.map(([x, z], i): [number, number, number] => [x, -.012 + Math.sin(i * 1.37) * .013 - .08 * x, z]);
  for (let i = 0; i < rim.length; i++) {
    mesh.triangle(mid, rim[i]!, rim[(i + 1) % rim.length]!, (i % 3 ? warm : amber).clone().multiplyScalar(i % 2 ? 1 : .82));
  }
  mesh.sweep([
    { at: [-.004, .013, .015], size: [.004, .003], color: gold, alpha: 1 },
    { at: [-.021, .016, -.048], size: [.004, .003], color: amber, alpha: 1 },
    { at: [-.064, .002, -.133], size: [.002, .002], color: warm, alpha: 1 },
  ], 4);
}

function spark(mesh: SpiritEffectMesh, tint: Color, stardust: boolean) {
  const at: [number, number, number] = [0, 0, 0];
  mesh.jewel(at, stardust ? [.04, .076, .043] : [.053, .147, .052], tint);
  mesh.jewel(at, stardust ? [.075, .031, .036] : [.107, .044, .054], tint.clone().lerp(white, .53), Math.PI / 4);
  if (stardust) {
    mesh.jewel([.084, .054, .022], [.016, .022, .016], white);
    mesh.jewel([-.07, -.048, -.03], [.018, .025, .018], indigo);
  }
}

function brush(mesh: SpiritEffectMesh) {
  for (let strand = 0; strand < 4; strand++) mesh.sample(14, (t) => {
    const width = Math.sin(t * Math.PI) ** .54;
    return {
      at: [.025 * strand - .038 + Math.sin(t * 4.4 - .4) * .043, .009 * strand + .03 * width, (t - .5) * (.35 - .032 * strand)],
      size: [.004 + width * (strand === 0 ? .052 : .029), .012 * width + .003],
      color: ink.clone().lerp(new Color('#686184'), .14 * strand), alpha: 1,
    };
  }, 5);
  for (let i = 0; i < 4; i++) {
    mesh.jewel([.085 + .033 * i, .004, -.09 + .025 * i], [.013 + .004 * (i % 2), .006, .015], ink);
  }
}

export const trailCounts = {
  trail_leaves: 9, trail_sparkles: 9, trail_ink: 7, trail_stardust: 13,
} as const;

export type TrailId = keyof typeof trailCounts;

const meshes = new Map<TrailId, ReturnType<SpiritEffectMesh['build']>>();
export function trailMotif(id: TrailId) {
  let geometry = meshes.get(id);
  if (!geometry) {
    const mesh = new SpiritEffectMesh();
    if (id === 'trail_leaves') leaf(mesh);
    else if (id === 'trail_ink') brush(mesh);
    else spark(mesh, id === 'trail_stardust' ? indigo : gold, id === 'trail_stardust');
    geometry = mesh.build();
    meshes.set(id, geometry);
  }
  return geometry;
}

const horn = new Color('#edc581');
const blue = new Color('#488cac');
const glacier = new Color('#95ceda');
const foam = new Color('#d5eeec');
const eye = new Color('#253e57');
const normalZ = new Vector3(0, 0, 1);

function dragonHead(mesh: SpiritEffectMesh) {
  const oval = (x: number, y: number, z: number, width: number, length: number, height: number, color: Color) => {
    mesh.sample(12, (t) => {
      const taper = Math.max(.023, Math.sin(t * Math.PI) ** .61);
      return {
        at: [x, y, z + (t - .5) * length],
        size: [width * taper, height * taper], color: color.clone().lerp(foam, .35 * Math.sin(t * Math.PI)), alpha: 1,
      };
    }, 10);
  };
  oval(0, .022, .054, .141, .302, .108, glacier);
  oval(0, -.02, .173, .106, .186, .071, foam);
  oval(0, -.064, .156, .087, .145, .043, blue);
  for (const side of [-1, 1]) {
    mesh.sample(10, (t) => ({
      at: [side * (.088 + .047 * t + .016 * Math.sin(t * Math.PI)), .071 + .184 * t, -.034 - .12 * t],
      size: [.032 * (1 - t) + .001, .022 * (1 - t) + .001],
      color: horn.clone().lerp(foam, .42 * t), alpha: 1,
    }));
    mesh.sample(11, (t) => ({
      at: [side * (.086 + .16 * t), -.003 + .036 * t + Math.sin(t * 2.6) * .052, .181 + .08 * Math.sin(t * 3.3) - .075 * t],
      size: [.012 * (1 - t) + .002, .008 * (1 - t) + .002],
      color: foam, alpha: 1,
    }));
    mesh.jewel([side * .111, .061, .134], [.032, .027, .035], eye, .4);
    mesh.jewel([side * .128, .074, .153], [.010, .010, .009], foam);
    mesh.jewel([side * .051, .009, .251], [.012, .009, .010], eye, .1);
    // Broad cheek fins are pleated into the silhouette.
    const inner: [number, number, number] = [side * .08, .012, .026];
    const middle: [number, number, number] = [side * .171, .067, -.093];
    mesh.triangle(inner, middle, [side * .241, .146, -.18], glacier);
    mesh.triangle(inner, [side * .241, .146, -.18], [side * .14, .088, -.067], foam);
    mesh.triangle(inner, [side * .224, .028, -.161], middle, blue);
  }
  mesh.jewel([0, .118, .064], [.035, .032, .051], horn, .6);
}

function dragonBody(mesh: SpiritEffectMesh) {
  // Z is also the coordinate along which the vertex shader bends the entire figure.
  const ribs = 29;
  mesh.sample(ribs, (t) => {
    const taper = (.1 + .9 * (1 - t ** 1.2)) * (.95 + .05 * Math.sin(ribs * t * Math.PI));
    return {
      at: [0, 0, -.11 - 1.54 * t],
      size: [.096 * taper, .083 * taper],
      color: blue.clone().lerp(glacier, .35 + .29 * Math.cos(t * 54)), alpha: 1,
    };
  }, 9);
  for (const side of [-1, 1]) mesh.sample(ribs, (t) => {
    const r = .089 * (1 - t) ** .74 + .006;
    return {
      at: [side * r * .91, -.012, -.11 - 1.54 * t],
      size: [.010 + r * .16, .009 + r * .12],
      color: glacier.clone().lerp(foam, .28), alpha: 1,
    };
  }, 5);
  for (let i = 0; i < 12; i++) {
    const t = (i + 1) / 14;
    const s = 1 - t * .81;
    const z = -.11 - t * 1.54;
    mesh.triangle([0, .058 * s, z + .03], [0, .107 * s, z - .077], [0, .049 * s, z - .08], i % 3 ? glacier : foam);
  }
  for (const side of [-1, 1]) {
    mesh.sample(14, (t) => ({
      at: [side * Math.sin(t * 2.05) * .128, .018 + t * .11, -1.55 - t * .31],
      size: [.053 * Math.sin(Math.PI * t) + .002, .013], color: glacier.clone().lerp(foam, t), alpha: 1,
    }), 6, normalZ);
  }
}

let dragon: { head: ReturnType<SpiritEffectMesh['build']>; body: ReturnType<SpiritEffectMesh['build']> } | undefined;
export function trailDragon() {
  if (!dragon) {
    const head = new SpiritEffectMesh(), body = new SpiritEffectMesh();
    dragonHead(head);
    dragonBody(body);
    dragon = { head: head.build(), body: body.build() };
  }
  return dragon;
}
