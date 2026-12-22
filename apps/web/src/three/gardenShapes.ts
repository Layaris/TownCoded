import * as THREE from 'three';
import { seeded } from './voxel';
import { SMALL_LEAVES, SOLID, cutLeaf } from './leafAtlas';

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
 * One unit from the middle to the edge and one tall, its top at y = 1. `snow`: snow in the crack in place of the moss.
 */
export const SLABS = 7;
export const slabShape = (which: number, fine = true, snow = false) => once(`slab:${which % SLABS}:${fine}:${snow}`, () => {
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
    if (snow) {
      const white = Math.min(1, moss * 1.3), lit = tone * (1 - white) + 1.12 * white;
      return s.point(x * k, y - (row > 2 ? .05 * Math.max(0, worn) : 0), z * k, [lit * (1 - white * .03), lit, lit * (1 + white * .05)]);
    }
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
  const s = new Sheet(), wide = petals > 5 ? .165 : .25;
  // Along the petal: how far, how wide, how high, how light. It opens like a cup and curls at the rim; each lies a little over the next.
  const rows = [[.05, .2, .0, .40], [.16, .55, .05, .66], [.29, .92, .105, .92], [.40, 1, .14, 1.06], [.48, .82, .135, 1.14], [.525, .44, .115, 1.2]] as const, across = [-1, -.5, 0, .5, 1];
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU + .06 * Math.sin(i * 5), c = Math.cos(a), n = Math.sin(a);
    const ids = rows.map(([d, w, y, shade], row) => across.map((q) => {
      const side = q * w * wide, far = d - (row === 5 ? .035 * Math.max(0, 1 - Math.abs(q) * 2) : .012 * q * q * row), ruffle = row > 2 ? .012 * Math.sin(q * 6 + i * 2) : 0;
      return s.point(c * far - n * side, y + .035 * q * q * (row > 0 ? 1 : 0) + .045 * q * Math.min(1, row / 3) + ruffle, n * far + c * side, shade * (q ? (Math.abs(q) < 1 ? 1.03 : .88 + .06 * q) : .80 + .03 * row));
    }));
    for (let row = 1; row < ids.length; row++) for (let k = 1; k < across.length; k++) {
      const [e, f, g, h] = [ids[row - 1]![k - 1]!, ids[row - 1]![k]!, ids[row]![k - 1]!, ids[row]![k]!];
      s.tri(e, f, g); s.tri(f, h, g);
    }
  }
  // The heart: a round button of gold and a crown of small stamens.
  const N = 8, foot = Array.from({ length: N }, (_, i) => s.point(Math.cos((i / N) * TAU) * .085, .03, Math.sin((i / N) * TAU) * .085, [.95, .60, .2])), high = Array.from({ length: N }, (_, i) => s.point(Math.cos((i / N) * TAU) * .06, .085, Math.sin((i / N) * TAU) * .06, [1.25, .92, .36])), top = s.point(0, .105, 0, [1.4, 1.12, .5]);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    s.tri(foot[j]!, foot[i]!, high[i]!); s.tri(foot[j]!, high[i]!, high[j]!); s.tri(high[j]!, high[i]!, top);
    if (i % 2) continue;
    const a = (i / N) * TAU + .3, at = (d: number, y: number, side: number, tone: [number, number, number]) => s.point(Math.cos(a) * d - Math.sin(a) * side, y, Math.sin(a) * d + Math.cos(a) * side, tone);
    const l = at(.08, .06, -.009, [1.2, 1.1, .8]), r = at(.08, .06, .009, [1.2, 1.1, .8]), m = at(.165, .15, -.02, [1.4, 1, .35]), o = at(.165, .15, .02, [1.4, 1, .35]), t = at(.185, .175, 0, [1.4, 1.05, .4]);
    s.tri(l, m, r); s.tri(r, m, o); s.tri(m, t, o);
  }
  return skyward(s.build(), .35);
});

/** Thin things seen from both sides are lit like the lawn under them: a leaf that turns its back to the sun is not black. */
const skyward = (g: THREE.BufferGeometry, much: number) => {
  const n = g.attributes.normal!, v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    if (v.y < 0) v.negate();
    v.lerp(up, much).normalize().toArray(n.array, i * 3);
  }
  return g;
};
/** A tuft: blades that bend outwards, one unit tall. */
export const tuftShape = (blades = 7, wide = .11) => once(`tuft:${blades}:${wide}`, () => {
  const s = new Sheet(), r = seeded(`tuft-${blades}`);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU + r() * .6, h = .62 + r() * .4, out = .3 + r() * .5, c = Math.cos(a), n = Math.sin(a);
    const put = (d: number, side: number, y: number, shade: number) => s.point(c * d - n * side, y, n * d + c * side, shade);
    // Upright at the foot, then it bends under its own weight; a fold along the middle catches the light.
    const rows = [[.05, .6, 0, .46], [.05 + out * .16, 1, .42, .74], [.05 + out * .48, .74, .8, .98]].map(([d, w, y, shade]) => [put(d!, -wide * w!, h * y!, shade!), put(d!, wide * w!, h * y!, shade! * 1.12)] as const);
    const tip = put(.05 + out, 0, h * .97, 1.2);
    for (let k = 1; k < rows.length; k++) { const [l0, r0] = rows[k - 1]!, [l1, r1] = rows[k]!; s.tri(l0, l1, r0); s.tri(r0, l1, r1); }
    s.tri(rows[2]![0], tip, rows[2]![1]);
  }
  return skyward(s.build(), .72);
});

/** A round bush: a dark heart under sprays of small leaves cut out of the shared picture (`leafMaterial()`), one unit each way. */
export const bushShape = () => once('bush', () => {
  const random = seeded('bush'), at: number[] = [], normal: number[] = [], color: number[] = [], uv: number[] = [], index: number[] = [];
  const core = new THREE.IcosahedronGeometry(.78, 2), q = core.attributes.position!;
  for (let i = 0; i < q.count; i++) {
    const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)], k = .44 + .22 * y;
    at.push(x, y, z); normal.push(x, y, z); color.push(k, k, k); uv.push(...SOLID); index.push(i);
  }
  core.dispose();
  const out = new THREE.Vector3(), face = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3();
  const any = () => random() - .5, sprays = 30;
  for (let i = 0; i < sprays; i++) {
    const h = 1 - (i + .5) / sprays * 1.5, a = i * 2.39996 + random() * .6, s = Math.sqrt(1 - h * h), light = any() * .16, half = .5 + random() * .16;
    out.set(Math.cos(a) * s, h, Math.sin(a) * s);
    face.set(out.x + any() * .9, out.y + any() * .9, out.z + any() * .9).normalize();
    up.set(any(), any() + .3, any()); up.addScaledVector(face, -up.dot(face)).normalize();
    side.crossVectors(up, face);
    const first = at.length / 3;
    for (const [u, v] of [[0, 0], [.5, 0], [1, 0], [0, 1], [.5, 1], [1, 1]] as const) {
      p.copy(out).multiplyScalar(.86).addScaledVector(side, (u - .5) * 2 * half).addScaledVector(up, (1 - 2 * v) * half).addScaledVector(face, u === .5 ? .02 : -.2 * half);
      const k = .78 + .42 * THREE.MathUtils.smoothstep(p.y, -.6, 1) + light;
      at.push(p.x, p.y, p.z); color.push(k * (1 + .12 * Math.max(0, p.y)), k, k * .92);
      p.y += .25; p.normalize(); normal.push(p.x, p.y, p.z);
      uv.push(...cutLeaf(SMALL_LEAVES, u, v));
    }
    index.push(first, first + 3, first + 1, first + 1, first + 3, first + 4, first + 1, first + 4, first + 2, first + 2, first + 4, first + 5);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, wide] of [['position', at, 3], ['normal', normal, 3], ['color', color, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, wide));
  g.setIndex(index);
  return g;
});

/** One side of a butterfly, from the body (x = 0) towards +x, one unit wide; +z is behind. The other side is its mirror. */
export const wingShape = () => once('wing', () => {
  // A dome of scales: bright by the body, darker veins towards a dark rim with pale spots.
  const s = new Sheet(), lobe = (corners: [number, number][], [cx, cz]: [number, number]) => {
    const curve = new THREE.CatmullRomCurve3(corners.map(([x, z]) => new THREE.Vector3(x, 0, z)), true).getPoints(26).slice(0, -1);
    const at = (p: THREE.Vector3, k: number, tone: number | [number, number, number]) => s.point(cx + (p.x - cx) * k, .055 * (1 - k * k), cz + (p.z - cz) * k, tone);
    const middle = s.point(cx, .055, cz, 1.3), dark: [number, number, number] = [.17, .11, .13], n = curve.length;
    const rows = [[.42, 1.16], [.78, .86]].map(([k, tone]) => curve.map((p, i) => at(p, k!, tone! * (i % 3 ? 1 : .72))));
    const inner = curve.map((p) => at(p, .79, dark)), pale = curve.map((p, i) => at(p, .90, i % 3 === 1 ? [1.5, 1.42, 1.3] : dark)), outer = curve.map((p, i) => at(p, i % 3 ? 1 : .985, dark));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      s.tri(middle, rows[0]![i]!, rows[0]![j]!);
      for (const [a, b] of [[rows[0]!, rows[1]!], [inner, pale], [pale, outer]] as const) { s.tri(a[i]!, b[i]!, b[j]!); s.tri(a[i]!, b[j]!, a[j]!); }
    }
  };
  lobe([[.03, .02], [.2, -.32], [.52, -.6], [.86, -.66], [1, -.5], [.93, -.22], [.7, .02], [.34, .1]], [.55, -.3]);
  lobe([[.03, .03], [.34, .08], [.66, .14], [.76, .34], [.62, .6], [.4, .68], [.2, .46]], [.42, .32]);
  const body = [-.34, -.1, .16, .5].map((z, i) => [s.point(0, .05, z, [.3, .22, .2]), s.point([.02, .06, .05, .01][i]!, 0, z, [.18, .12, .12])] as const);
  for (let i = 1; i < body.length; i++) { const [a, b] = body[i - 1]!, [c, d] = body[i]!; s.tri(a, b, c); s.tri(b, d, c); }
  return skyward(s.build(), .5);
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
