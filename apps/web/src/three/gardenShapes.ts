import * as THREE from 'three';
import { seeded } from './voxel';

/**
 * Small things of the lawn, made in code: slabs of the paths, stones, flowers, tufts, bushes, wings of a butterfly. Each is one unit
 * wide, stands on y = 0 unless said, and is painted in light and dark only: who draws it multiplies its colour.
 * Drawn many times (`InstancedMesh`) or poured together in one mesh (`Heap`).
 */
const TAU = Math.PI * 2;
const kept = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => {
  let g = kept.get(key);
  if (!g) kept.set(key, g = make());
  return g;
};

class Sheet {
  at: number[] = [];
  color: number[] = [];
  index: number[] = [];
  point(x: number, y: number, z: number, shade: number | readonly [number, number, number] = 1): number {
    this.at.push(x, y, z);
    if (typeof shade === 'number') this.color.push(shade, shade, shade);
    else this.color.push(...shade);
    return this.at.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.index.push(a, b, c);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/**
 * A flat stone, worn by the feet: an uneven outline with soft corners, a rounded edge, moss in the crack around it.
 * One unit from the middle to the edge and one tall, its top at y = 1.
 */
export const SLABS = 7;
export const slabShape = (which: number, fine = true) => once(`slab:${which % SLABS}:${fine}`, () => {
  const r = seeded(`slab-${which % SLABS}`), corners = 5 + (which % 3), s = new Sheet();
  let outline = Array.from({ length: corners }, (_, i) => {
    const a = ((i + (r() - .5) * .5) / corners) * TAU, d = .98 + r() * .2;
    return [Math.cos(a) * d, Math.sin(a) * d] as const;
  });
  // Corners cut twice: long straight sides, soft turns.
  for (let pass = 0; pass < (fine ? 2 : 1); pass++) outline = outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!, cut = pass ? .25 : .15;
    return [[p[0] + (q[0] - p[0]) * cut, p[1] + (q[1] - p[1]) * cut], [q[0] + (p[0] - q[0]) * cut, q[1] + (p[1] - q[1]) * cut]] as const;
  });
  const n = outline.length, phase = r() * 9;
  const rows: [number, number, number][] = fine ? [[1.02, 0, .46], [1, .52, .74], [.955, .86, 1.02], [.84, .99, 1.03]] : [[1.02, 0, .5], [.98, .7, .86], [.88, 1, 1.02]];
  const ids = rows.map(([k, y, shade], row) => outline.map(([x, z], i) => {
    const worn = Math.sin(i * 1.9 + phase) * Math.sin(i * .7 + phase * 2);
    const tone = shade * (1 + .045 * worn);
    // Moss at the foot, more on one side.
    const moss = row < 2 ? .55 + .35 * Math.sin(i / n * TAU + phase) : row === 2 ? .12 : 0;
    return s.point(x * k, y - (row > 2 ? .05 * Math.max(0, worn) : 0), z * k, [tone * (1 - moss * .3), tone * (1 - moss * .02), tone * (1 - moss * .52)]);
  }));
  for (let row = 1; row < ids.length; row++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [a, b, c, d] = [ids[row - 1]![i]!, ids[row - 1]![j]!, ids[row]![i]!, ids[row]![j]!];
    s.tri(a, c, b);
    s.tri(b, c, d);
  }
  const middle = s.point(0, .96, 0, .95), last = ids.at(-1)!;
  for (let i = 0; i < n; i++) s.tri(last[i]!, middle, last[(i + 1) % n]!);
  return s.build();
});

/** A stone with a few flat faces, half in the ground: lit from above, dark at the foot. `snow`: a cap of snow. */
export const STONES = 5;
export const stoneShape = (which: number, fine = false, snow = false) => once(`stone:${which % STONES}:${fine}:${snow}`, () => {
  const r = seeded(`stone-${which % STONES}`), ball = new THREE.IcosahedronGeometry(1, fine ? 3 : 1), p = ball.attributes.position!, v = new THREE.Vector3();
  const cuts = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(r() - .5, (r() - .35) * .9, r() - .5).normalize(), d: .68 + r() * .2 }));
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over * .92);
    }
    v.multiplyScalar(1 + .035 * Math.sin(v.x * 7 + which) * Math.sin(v.z * 6 + v.y * 5));
    const white = snow && v.y > .22 + .12 * Math.sin(v.x * 5 + v.z * 4 + which);
    if (white) v.y += .07;
    p.setXYZ(i, v.x, v.y, v.z);
    const up = THREE.MathUtils.smoothstep(v.y, -.35, .75), shade = .56 + .52 * up, moss = (1 - up) * .35;
    color.set(white ? [1.5, 1.55, 1.6] : [shade * (1 - moss * .5), shade, shade * (1 - moss * .8)], i * 3);
  }
  ball.setAttribute('color', new THREE.BufferAttribute(color, 3));
  ball.deleteAttribute('uv');
  // The ball comes in loose triangles: soft shading over nearly flat faces, sharp between two of them.
  const normal = new THREE.Vector3(), face: THREE.Vector3[] = [], round = new Map<string, number[]>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    face.push(b.cross(c).clone());
    for (let k = 0; k < 3; k++) {
      const key = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)].map((x) => Math.round(x * 500)).join();
      (round.get(key) ?? round.set(key, []).get(key)!).push(i / 3);
    }
  }
  const normals = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const own = face[Math.floor(i / 3)]!, key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 500)).join();
    normal.set(0, 0, 0);
    for (const f of round.get(key)!) if (face[f]!.angleTo(own) < .62) normal.add(face[f]!);
    (normal.lengthSq() ? normal : normal.copy(own)).normalize().toArray(normals, i * 3);
  }
  ball.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  ball.setIndex([...Array(p.count).keys()]);
  return ball;
});

/** A flower that looks up: five petals with a notch, folded along the middle, and its heart. One unit wide, the heart at y = 0. */
export const flowerShape = (petals = 5) => once(`flower:${petals}`, () => {
  const s = new Sheet(), wide = petals > 5 ? .17 : .27;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU, c = Math.cos(a), n = Math.sin(a), put = (d: number, side: number, y: number, shade: number) => s.point(c * d - n * side, y, n * d + c * side, shade);
    const root = put(.06, 0, 0, .62), left = put(.33, -wide, .13, .98), right = put(.33, wide, .13, .98), fold = put(.32, 0, .06, .84), tipL = put(.5, -wide * .5, .1, 1.12), tipR = put(.5, wide * .5, .1, 1.12), notch = put(.45, 0, .07, 1.02);
    s.tri(root, fold, left); s.tri(root, right, fold); s.tri(fold, tipL, left); s.tri(fold, notch, tipL); s.tri(fold, right, tipR); s.tri(fold, tipR, notch);
  }
  const heart = Array.from({ length: 6 }, (_, i) => s.point(Math.cos((i / 6) * TAU) * .1, .04, Math.sin((i / 6) * TAU) * .1, [1.05, .72, .28])), top = s.point(0, .13, 0, [1.35, 1.02, .42]);
  for (let i = 0; i < 6; i++) s.tri(heart[(i + 1) % 6]!, heart[i]!, top);
  return s.build();
});

/** A tuft: blades that bend outwards, one unit tall. */
export const tuftShape = (blades = 7, wide = .11) => once(`tuft:${blades}:${wide}`, () => {
  const s = new Sheet(), r = seeded(`tuft-${blades}`);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU + r() * .6, h = .62 + r() * .4, out = .3 + r() * .5, c = Math.cos(a), n = Math.sin(a);
    const put = (d: number, side: number, y: number, shade: number) => s.point(c * d - n * side, y, n * d + c * side, shade);
    const [a0, b0] = [put(.05, -wide * .6, 0, .5), put(.05, wide * .6, 0, .5)], [a1, b1] = [put(out * .3, -wide, h * .55, .82), put(out * .3, wide, h * .55, .92)], tip = put(out, 0, h, 1.16);
    s.tri(a0, a1, b0); s.tri(b0, a1, b1); s.tri(a1, tip, b1);
  }
  return s.build();
});

/** A round bush of leaves, half a unit up and down: dark inside, bright on top. */
export const bushShape = () => once('bush', () => {
  const s = new Sheet(), leaves = 74, up = new THREE.Vector3(), side = new THREE.Vector3(), along = new THREE.Vector3(), p = new THREE.Vector3();
  const core = new THREE.IcosahedronGeometry(.8, 1), q = core.attributes.position!;
  for (let i = 0; i < q.count; i++) s.index.push(s.point(q.getX(i), q.getY(i), q.getZ(i), .42 + .2 * q.getY(i)));
  core.dispose();
  for (let i = 0; i < leaves; i++) {
    const y = 1 - ((i + .5) / leaves) * 1.55, d = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
    up.set(Math.cos(a) * d, y, Math.sin(a) * d);
    side.set(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(up, (i % 5) * .5 - 1);
    along.crossVectors(side, up);
    const shade = .72 + .36 * THREE.MathUtils.smoothstep(y, -.4, .9) + ((i * 7) % 5) * .028;
    const put = (l: number, w: number, h: number, k: number) => (p.copy(up).multiplyScalar(.76 + h).addScaledVector(along, l).addScaledVector(side, w), s.point(p.x, p.y, p.z, shade * k));
    const root = put(-.24, 0, .02, .72), left = put(.02, -.17, .15, .95), right = put(.02, .17, .15, 1.02), tip = put(.3, 0, .2, 1.12), rib = put(.02, 0, .1, .86);
    s.tri(root, rib, left); s.tri(root, right, rib); s.tri(rib, tip, left); s.tri(rib, right, tip);
  }
  return s.build();
});

/** One side of a butterfly, from the body (x = 0) towards +x, one unit wide; +z is behind. The other side is its mirror. */
export const wingShape = () => once('wing', () => {
  const s = new Sheet(), lobe = (points: [number, number][], [cx, cz]: [number, number]) => {
    const middle = s.point(cx, .01, cz, 1.15), inner = points.map(([x, z]) => s.point(cx + (x - cx) * .72, 0, cz + (z - cz) * .72, 1)), dark: [number, number, number] = [.24, .16, .17];
    const outer = points.map(([x, z]) => s.point(x, 0, z, dark)), edge = points.map(([x, z]) => s.point(cx + (x - cx) * .74, 0, cz + (z - cz) * .74, dark));
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      s.tri(middle, inner[i]!, inner[j]!); s.tri(edge[i]!, outer[i]!, outer[j]!); s.tri(edge[i]!, outer[j]!, edge[j]!);
    }
  };
  lobe([[.03, .02], [.2, -.32], [.52, -.6], [.86, -.66], [1, -.5], [.93, -.22], [.7, .02], [.34, .1]], [.55, -.3]);
  lobe([[.03, .03], [.34, .08], [.66, .14], [.76, .34], [.62, .6], [.4, .68], [.2, .46]], [.42, .32]);
  const body = [-.34, -.1, .16, .5].map((z, i) => [s.point(0, .05, z, [.3, .22, .2]), s.point([.02, .06, .05, .01][i]!, 0, z, [.18, .12, .12])] as const);
  for (let i = 1; i < body.length; i++) { const [a, b] = body[i - 1]!, [c, d] = body[i]!; s.tri(a, b, c); s.tri(b, d, c); }
  return s.build();
});

/** Many shapes in one mesh, each with its place and colour. */
export class Heap {
  private list: { shape: THREE.BufferGeometry; at: THREE.Matrix4; tint: THREE.Color }[] = [];
  add(shape: THREE.BufferGeometry, at: THREE.Matrix4, tint: THREE.ColorRepresentation) {
    this.list.push({ shape, at: at.clone(), tint: new THREE.Color(tint) });
  }
  build(): THREE.BufferGeometry {
    const many = this.list.reduce((n, { shape }) => n + shape.attributes.position!.count, 0);
    const at = new Float32Array(many * 3), normal = new Int8Array(many * 4), color = new Uint16Array(many * 3), index: number[] = [], v = new THREE.Vector3(), turn = new THREE.Matrix3();
    let first = 0;
    for (const { shape, at: matrix, tint } of this.list) {
      const { position: p, normal: n, color: c } = shape.attributes, ix = shape.index!;
      turn.getNormalMatrix(matrix);
      for (let i = 0; i < ix.count; i++) index.push(first + ix.getX(i));
      for (let i = 0; i < p!.count; i++, first++) {
        v.fromBufferAttribute(p!, i).applyMatrix4(matrix).toArray(at, first * 3);
        v.fromBufferAttribute(n!, i).applyMatrix3(turn).normalize();
        normal.set([v.x * 127, v.y * 127, v.z * 127], first * 4);
        color.set([tint.r * c!.getX(i), tint.g * c!.getY(i), tint.b * c!.getZ(i)].map((k) => Math.min(1, k) * 65535), first * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
  }
}
