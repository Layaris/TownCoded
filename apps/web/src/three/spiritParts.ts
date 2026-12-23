import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DYE_BY_ID, RANKS, type AgentView } from '@towncoded/shared';
import { flatEmbroidery } from './Embroidery';
import { graphicAsset, graphicsAssets } from './graphics';
import { canPaint } from './painted';
import { KIND } from './spiritPaint';
import { HAND_BONES, jointed } from './handShapes';
import { pressed, toHead, wornParts } from './wornShapes';

/** The bones, in the order the files know them (BONES in scripts/spirits/spirit.py): where each hangs from, and where it is. */
export const BONES = {
  hips: [null, 0, 0.8, 0], chest: ['hips', 0, 0.93, 0], head: ['chest', 0, 1.37, -0.02],
  leftArm: ['chest', -0.29, 1.185, -0.01], foreL: ['leftArm', -0.445, 0.87, 0.005], cuffL: ['foreL', -0.51, 0.74, 0],
  rightArm: ['chest', 0.29, 1.185, -0.01], foreR: ['rightArm', 0.445, 0.87, 0.005], cuffR: ['foreR', 0.51, 0.74, 0],
  leftLeg: ['hips', -0.15, 0.774, 0], shinL: ['leftLeg', -0.155, 0.42, 0.01], rightLeg: ['hips', 0.15, 0.774, 0], shinR: ['rightLeg', 0.155, 0.42, 0.01],
  tailL: ['head', -0.415, 2, -0.12], tailR: ['head', 0.415, 2, -0.12], back1: ['head', 0, 1.62, -0.44], back2: ['back1', 0, 1.18, -0.47],
  sideL: ['head', -0.4, 1.62, 0.08], sideR: ['head', 0.4, 1.62, 0.08],
  // Hands (after those of the files, that know only the forearm): turned at the grip, fingers that fold twice, a thumb. See `handShapes.ts`.
  ...HAND_BONES,
} as const;
export type BoneName = keyof typeof BONES;
export const BONE_NAMES = Object.keys(BONES) as BoneName[];

type Role = 'base' | 'outfit' | 'hair' | 'beard' | 'charm';
const OUTFITS = new Set(['haori', 'happi', 'hakama', 'kimono', 'yukata', 'kitsune_robe', 'starlight_robe']);
const part = (name: string) => `${graphicsAssets}/spiriti/${name}.glb`;

/** The finer face, with longer lashes; the other one has a squarer jaw and thicker brows. */
export const fineFace = ({ look }: AgentView) => look.beard === 'none' && ['bob', 'long', 'twintails', 'bun', 'curly_long'].includes(look.hair);

/** The files a spirit is made of. Hats and what it holds are drawn in code (`wornShapes.ts`). */
export function spiritFiles(agent: AgentView): { role: Role; url: string }[] {
  const { hair, beard } = agent.look;
  const files: { role: Role; url: string }[] = [
    { role: 'base', url: part(fineFace(agent) ? 'base-5' : 'base-strong-5') },
    { role: 'outfit', url: part(`outfit-${OUTFITS.has(agent.outfit ?? '') ? agent.outfit : 'haori'}-5`) },
  ];
  if (hair !== 'bald') files.push({ role: 'hair', url: part(`hair-${hair}-5`) });
  if (beard !== 'none') files.push({ role: 'beard', url: part(`beard-${beard}-5`) });
  const charm = agent.level === 0 ? graphicAsset('extra/ofuda') : null;
  if (charm) files.push({ role: 'charm', url: charm });
  return files;
}

/** The paper charm of who has just arrived, leaning on the hair. */
const charmAt = new THREE.Matrix4().makeTranslation(0, 0, -0.025).multiply(toHead), onSkin = new THREE.Matrix4().makeTranslation(0, 0, -0.1);

export interface SpiritShape {
  geometry: THREE.BufferGeometry;
  /** The same vertices with fewer triangles: for who is far, and for who is very far. */
  lighter: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** Textured or see-through pieces, each on its bone. */
  kept: { geometry: THREE.BufferGeometry; material: THREE.Material; bone: BoneName }[];
}

const skinTone = new THREE.Color(), hairTone = new THREE.Color(), tone = new THREE.Color();
const at = new THREE.Vector3(), facing = new THREE.Matrix3();

/** One geometry for the whole spirit: everything that has a colour of its own keeps it in the vertices. */
export function spiritShape(agent: AgentView, files: readonly { role: Role; scene: THREE.Object3D }[]): SpiritShape {
  skinTone.set(agent.look.skin);
  hairTone.set(agent.look.hairColor);
  // Black hair is never black: it would be a hole in the picture.
  hairTone.r = hairTone.r * 0.94 + 0.012;
  hairTone.g = hairTone.g * 0.94 + 0.009;
  hairTone.b = hairTone.b * 0.94 + 0.012;
  const press = pressed(agent);
  const pieces: THREE.BufferGeometry[] = [];
  const cloth: THREE.BufferGeometry[] = [];
  const kept: SpiritShape['kept'] = [];
  for (const { role, scene } of files) {
    scene.updateMatrixWorld(true);
    // The lighter copies of a file (scripts/spirits/pack.mjs) are other triangles on the same vertices.
    const lights = new Map<unknown, THREE.BufferAttribute[]>();
    scene.traverse((node) => {
      const far = node instanceof THREE.Mesh && Number(node.userData.far);
      if (!far) return;
      const { position } = (node as THREE.Mesh).geometry.attributes, list = lights.get(position) ?? [];
      list[far - 1] = (node as THREE.Mesh).geometry.index!;
      lights.set(position, list);
    });
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material) || node.userData.far) return;
      if (role === 'charm') {
        const name = String(node.userData.name ?? node.name);
        if (!/Ofuda/.test(name.replace('Testa Ofuda', ''))) return;
        const matrix = node.matrixWorld.clone().premultiply(charmAt), bone: BoneName = 'head';
        if (agent.look.hair === 'bald') matrix.premultiply(onSkin);
        if (canPaint(node.material) && node.geometry.hasAttribute('normal')) pieces.push(rigid(node.geometry, matrix, node.material, bone));
        else kept.push({ geometry: node.geometry.clone().applyMatrix4(matrix.premultiply(new THREE.Matrix4().makeTranslation(-BONES[bone][1], -BONES[bone][2], -BONES[bone][3]))), material: node.material, bone });
        return;
      }
      const piece = sculpted(node.geometry, (node.material as THREE.Material).name, press);
      piece.userData.far = lights.get(node.geometry.attributes.position)?.map((i) => i.array);
      pieces.push(piece);
      if (role === 'outfit') cloth.push(piece);
    });
  }
  if (agent.dye) dyed(cloth, agent.dye);
  // What was drawn in code for this body: hats, masks, things in the hand.
  for (const { geometry, color, roughness = 1, metalness = 0, glow = '#000000', shine = 1, bone = 'head', glass } of wornParts(agent)) {
    if (glass) {
      kept.push({ geometry: geometry.translate(-BONES[bone][1], -BONES[bone][2], -BONES[bone][3]), material: glass, bone });
      continue;
    }
    pieces.push(rigid(geometry, new THREE.Matrix4(), new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: glow, emissiveIntensity: shine, vertexColors: geometry.hasAttribute('color') }), bone));
    geometry.dispose();
  }
  if (agent.stitch && (agent.outfit ?? 'haori') === 'haori') pieces.push(...sewn(agent.stitch, cloth));
  const seal = rankSeal(agent);
  if (seal) pieces.push(...seal);
  const geometry = mergeGeometries(pieces)!;
  const far = ([0, 1] as const).map((k) => pieces.map((p) => (p.userData.far as ArrayLike<number>[] | undefined)?.[k] ?? melted(p, GRAIN[k])));
  const starts: number[] = [];
  pieces.reduce((n, p) => (starts.push(n), n + p.attributes.position!.count), 0);
  for (const piece of pieces) piece.dispose();
  // Arms, hair and skirts leave the shape they were sculpted in: one generous ball.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 2.1);
  const lighter = far.map((lists) => {
    const g = new THREE.BufferGeometry(), index = new Uint32Array(lists.reduce((n, l) => n + l.length, 0));
    let at = 0;
    lists.forEach((list, i) => { for (let k = 0; k < list.length; k++) index[at++] = list[k]! + starts[i]!; });
    for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingSphere = geometry.boundingSphere;
    return g;
  }) as SpiritShape['lighter'];
  return { geometry, lighter, kept };
}

/** What melts together in the pieces that bring no lighter copy: clothes, hats, things in the hand. */
const GRAIN = [0.055, 0.11] as const;
function melted(g: THREE.BufferGeometry, cell: number): ArrayLike<number> {
  const p = g.attributes.position!, n = g.attributes.normal!, c = g.attributes.paint!, index = g.index!;
  if (index.count < 900) return index.array;
  const tint = (v: number) => Math.min(3, Math.floor(Math.sqrt(Math.max(0, v)) * 4));
  const first = new Map<number, number>(), owner = new Uint32Array(p.count);
  for (let v = 0; v < p.count; v++) {
    let key = ((Math.floor(p.getX(v) / cell) + 128) * 256 + Math.floor(p.getY(v) / cell) + 128) * 256 + Math.floor(p.getZ(v) / cell) + 128;
    // Not two sides of a cloth, nor two colours.
    key = key * 512 + (n.getX(v) > 0 ? 1 : 0) + (n.getY(v) > 0 ? 2 : 0) + (n.getZ(v) > 0 ? 4 : 0) + (tint(c.getX(v)) + tint(c.getY(v)) * 4 + tint(c.getZ(v)) * 16) * 8;
    const own = first.get(key);
    if (own === undefined) first.set(key, v);
    owner[v] = own ?? v;
  }
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = owner[index.getX(i)]!, b = owner[index.getX(i + 1)]!, d = owner[index.getX(i + 2)]!;
    if (a !== b && b !== d && a !== d) kept.push(a, b, d);
  }
  return kept.length ? kept : index.array;
}

const TAILS = new Set([BONE_NAMES.indexOf('tailL'), BONE_NAMES.indexOf('tailR')]);
function blank(count: number) {
  return { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), paint: new Float32Array(count * 4), mark: new Float32Array(count * 4), flow: new Float32Array(count * 4), skinIndex: new Uint8Array(count * 4), skinWeight: new Float32Array(count * 4) };
}
function geometryOf(a: ReturnType<typeof blank>, index: ArrayLike<number>) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  for (const k of ['paint', 'mark', 'flow', 'skinIndex', 'skinWeight'] as const) g.setAttribute(k, new THREE.BufferAttribute(a[k], 4));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
  return g;
}

/**
 * The colour of the dye works on the clothes: the cloth there is most of takes it, with its own light and shade, and so do the
 * shades of the same colour. Sash, trims and drawings keep theirs, so an outfit is still that outfit.
 */
function dyed(cloth: readonly THREE.BufferGeometry[], id: string) {
  const dye = DYE_BY_ID.get(id);
  if (!dye) return;
  const to = new THREE.Color(dye.color), hsl = { h: 0, s: 0, l: 0 };
  /** The hue of a vertex in one of 12, or 12 for greys, whites and blacks. */
  const hue = (c: THREE.BufferAttribute, i: number) => {
    tone.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHSL(hsl, THREE.SRGBColorSpace);
    return hsl.s < 0.16 || hsl.l < 0.09 || hsl.l > 0.93 ? 12 : Math.floor(hsl.h * 12) % 12;
  };
  const sum = new Float64Array(13), light = new Float64Array(13);
  const each = (what: (c: THREE.BufferAttribute, i: number, kind: number) => void) => cloth.forEach((g) => {
    const c = g.attributes.paint as THREE.BufferAttribute, m = g.attributes.mark!;
    for (let i = 0; i < c.count; i++) if (m.getX(i) === KIND.cloth) what(c, i, hue(c, i));
  });
  const shine = (c: THREE.BufferAttribute, i: number) => c.getX(i) * 0.3 + c.getY(i) * 0.59 + c.getZ(i) * 0.11;
  each((c, i, k) => {
    sum[k]!++;
    light[k]! += shine(c, i);
  });
  let main = 0;
  for (let k = 1; k < 13; k++) if (sum[k]! > sum[main]!) main = k;
  const near = (k: number) => k === main || (main < 12 && k < 12 && Math.min((k - main + 12) % 12, (main - k + 12) % 12) === 1);
  // White and light colours show every shade: softer folds, or they look grey.
  const depth = 1 - 0.55 * (to.r * 0.3 + to.g * 0.59 + to.b * 0.11);
  const mean = light[main]! / sum[main]!;
  each((c, i, k) => {
    if (!near(k)) return;
    const f = Math.min(1.7, Math.max(0.5, shine(c, i) / mean)) ** depth;
    c.setXYZ(i, Math.min(1, to.r * f), Math.min(1, to.g * f), Math.min(1, to.b * f));
  });
}

/** A piece sculpted for this skeleton. */
function sculpted(source: THREE.BufferGeometry, kindName: string, press: ReturnType<typeof pressed>) {
  const p = source.getAttribute('position'), n = source.getAttribute('normal'), c = source.getAttribute('color'), f = source.getAttribute('_flow');
  const j = source.getAttribute('skinIndex'), w = source.getAttribute('skinWeight');
  const kind = KIND[kindName as keyof typeof KIND] ?? KIND.cloth;
  const a = blank(p.count);
  const hair = kind === KIND.hair, skin = kind === KIND.skin || kind === KIND.face;
  const mul = hair ? hairTone : skin ? skinTone : null;
  const fore = [BONE_NAMES.indexOf('foreL'), BONE_NAMES.indexOf('foreR')];
  for (let i = 0; i < p.count; i++) {
    const at: [number, number, number] = [p.getX(i) / 8192, p.getY(i) / 8192, p.getZ(i) / 8192];
    // Tails tied at the sides stay out of the hat.
    a.position.set(hair && press && !TAILS.has(j.getX(i)) ? press(at) : at, i * 3);
    a.normal.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
    // Tones of hair and skin are stored halved, so they can go above one.
    const k = mul ? 2 : 1;
    if (hair) {
      // Tone, how far along the lock and across it: the single hairs are drawn from these (spiritPaint.ts).
      const t = c.getX(i) * 2;
      a.paint.set([t * hairTone.r, t * hairTone.g, t * hairTone.b, 0.8], i * 4);
      a.mark.set([kind, c.getW(i), c.getZ(i) * 2, c.getY(i) * 2], i * 4);
    } else {
      a.paint.set([c.getX(i) * k * (mul?.r ?? 1), c.getY(i) * k * (mul?.g ?? 1), c.getZ(i) * k * (mul?.b ?? 1), 0.8], i * 4);
      a.mark.set([kind, c.getW(i), 0, 0], i * 4);
    }
    a.flow.set([f.getX(i) / 512, f.getY(i) / 512, f.getZ(i) / 512, f.getW(i) / 512], i * 4);
    a.skinIndex.set([j.getX(i), j.getY(i), j.getZ(i), j.getW(i)], i * 4);
    a.skinWeight.set([w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], i * 4);
    const side = kind === KIND.skin ? fore.indexOf(j.getX(i)) : -1;
    if (side >= 0 && w.getX(i) > 0.99) jointed(at, side ? 'R' : 'L').forEach(([bone, weight], k) => {
      a.skinIndex[i * 4 + k] = BONE_NAMES.indexOf(bone);
      a.skinWeight[i * 4 + k] = weight;
    });
  }
  return geometryOf(a, source.index!.array);
}

/** A piece of the first spirits, or a small shape in code, fixed to one bone. */
function rigid(source: THREE.BufferGeometry, matrix: THREE.Matrix4, material: THREE.MeshStandardMaterial, bone: BoneName) {
  const p = source.getAttribute('position'), n = source.getAttribute('normal');
  const tint = material.vertexColors ? source.getAttribute('color') : undefined;
  const a = blank(p.count);
  facing.getNormalMatrix(matrix);
  const glow = Math.min(1.5, Math.max(material.emissive.r, material.emissive.g, material.emissive.b) * material.emissiveIntensity);
  const which = BONE_NAMES.indexOf(bone);
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(a.position, i * 3);
    at.fromBufferAttribute(n, i).applyMatrix3(facing).normalize().toArray(a.normal, i * 3);
    tone.copy(material.color);
    if (tint) tone.multiply(new THREE.Color(tint.getX(i), tint.getY(i), tint.getZ(i)));
    a.paint.set([tone.r, tone.g, tone.b, material.roughness], i * 4);
    a.mark.set([KIND.plain, 1, glow, material.metalness], i * 4);
    a.skinIndex[i * 4] = which;
    a.skinWeight[i * 4] = 1;
  }
  const flip = matrix.determinant() < 0;
  const count = source.index?.count ?? p.count;
  const index = Array.from({ length: count }, (_, i) => {
    const k = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i;
    return source.index ? source.index.getX(k) : k;
  });
  return geometryOf(a, index);
}

/** The embroidery of the Atelier, laid on the front of the haori: each stitch takes depth, slope and bones from the cloth under it. */
function sewn(stitch: NonNullable<AgentView['stitch']>, cloth: readonly THREE.BufferGeometry[]) {
  const flat = flatEmbroidery(stitch);
  const thread = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const out: THREE.BufferGeometry[] = [];
  for (const mirror of stitch.placement === 'sleeve' && stitch.pair ? [1, -1] : [1]) {
    const g = rigid(flat, new THREE.Matrix4().makeScale(mirror, 1, 1), thread, 'hips');
    const p = g.attributes.position!, joints = g.attributes.skinIndex!, weights = g.attributes.skinWeight!;
    g.computeBoundingBox();
    const box = g.boundingBox!;
    // Only the triangles that can be under a stitch.
    const under: [THREE.BufferGeometry, number, number, number][] = [];
    for (const c of cloth) {
      const q = c.attributes.position!, index = c.index!;
      for (let i = 0; i < index.count; i += 3) {
        const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
        const xs = t.map((k) => q.getX(k)), ys = t.map((k) => q.getY(k));
        if (Math.max(...xs) < box.min.x || Math.min(...xs) > box.max.x || Math.max(...ys) < box.min.y || Math.min(...ys) > box.max.y || t.every((k) => q.getZ(k) < 0)) continue;
        under.push([c, ...t]);
      }
    }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      let depth = -Infinity;
      for (const [c, k0, k1, k2] of under) {
        const q = c.attributes.position!;
        const x0 = q.getX(k0), y0 = q.getY(k0), x1 = q.getX(k1) - x0, y1 = q.getY(k1) - y0, x2 = q.getX(k2) - x0, y2 = q.getY(k2) - y0;
        const det = x1 * y2 - x2 * y1;
        if (Math.abs(det) < 1e-12) continue;
        const u = ((x - x0) * y2 - x2 * (y - y0)) / det, v = (x1 * (y - y0) - (x - x0) * y1) / det;
        if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
        const z = q.getZ(k0) * (1 - u - v) + q.getZ(k1) * u + q.getZ(k2) * v;
        if (z <= depth) continue;
        depth = z;
        const near = u > 0.5 ? k1 : v > 0.5 ? k2 : k0, sj = c.attributes.skinIndex!, sw = c.attributes.skinWeight!;
        joints.setXYZW(i, sj.getX(near), sj.getY(near), sj.getZ(near), sj.getW(near));
        weights.setXYZW(i, sw.getX(near), sw.getY(near), sw.getZ(near), sw.getW(near));
      }
      p.setZ(i, p.getZ(i) + (Number.isFinite(depth) ? depth : -0.2) + 0.002);
    }
    out.push(g);
  }
  flat.dispose();
  thread.dispose();
  return out;
}

/** The seal on the belt gains one petal for each rank. */
function rankSeal(agent: AgentView) {
  const rank = agent.level > 0 ? RANKS[agent.level] : null;
  if (!rank) return null;
  const enamel = new THREE.MeshStandardMaterial({ color: rank.color, roughness: 0.35, metalness: 0.1 });
  const brass = new THREE.MeshStandardMaterial({ color: '#ffd676', roughness: 0.3, metalness: 0.3 });
  const petal = new THREE.SphereGeometry(1, 12, 8);
  // On the belt, or on the jacket that hides it.
  const jacket = !agent.outfit || !OUTFITS.has(agent.outfit) || agent.outfit === 'haori';
  const c = jacket ? new THREE.Vector3(-0.172, 0.925, 0.228) : new THREE.Vector3(agent.outfit === 'happi' ? 0.13 : -0.115, 0.915, agent.outfit === 'happi' ? 0.262 : 0.236);
  const r = 0.05;
  const out = [];
  for (let i = 0; i <= agent.level; i++) {
    const a = i ? ((i - 1) * 2 * Math.PI) / agent.level : 0, far = i ? r * 0.72 : 0;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(c.x - Math.sin(a) * far, c.y + Math.cos(a) * far, c.z + (i ? 0 : 0.004)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a),
      i ? new THREE.Vector3(r * Math.min(0.42, 1.5 / agent.level + 0.12), r * 0.46, r * 0.24) : new THREE.Vector3(r * 0.36, r * 0.36, r * 0.32));
    out.push(rigid(petal, m, i ? enamel : brass, 'hips'));
  }
  petal.dispose();
  return out;
}
