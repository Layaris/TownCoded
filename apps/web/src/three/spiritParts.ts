import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RANKS, type AgentView } from '@towncoded/shared';
import { flatEmbroidery } from './Embroidery';
import { graphicAsset, graphicsAssets } from './graphics';
import { canPaint } from './painted';
import { KIND } from './spiritPaint';
import { wornParts } from './wornShapes';

/** The bones, in the order the files know them (BONES in scripts/spirits/spirit.py): where each hangs from, and where it is. */
export const BONES = {
  hips: [null, 0, 0.8, 0], chest: ['hips', 0, 0.93, 0], head: ['chest', 0, 1.37, -0.02],
  leftArm: ['chest', -0.29, 1.185, -0.01], foreL: ['leftArm', -0.445, 0.87, 0.005], cuffL: ['foreL', -0.51, 0.74, 0],
  rightArm: ['chest', 0.29, 1.185, -0.01], foreR: ['rightArm', 0.445, 0.87, 0.005], cuffR: ['foreR', 0.51, 0.74, 0],
  leftLeg: ['hips', -0.15, 0.774, 0], shinL: ['leftLeg', -0.155, 0.42, 0.01], rightLeg: ['hips', 0.15, 0.774, 0], shinR: ['rightLeg', 0.155, 0.42, 0.01],
  tailL: ['head', -0.5, 2, -0.12], tailR: ['head', 0.5, 2, -0.12], back1: ['head', 0, 1.62, -0.44], back2: ['back1', 0, 1.18, -0.47],
  sideL: ['head', -0.5, 1.62, 0.08], sideR: ['head', 0.5, 1.62, 0.08],
} as const;
export type BoneName = keyof typeof BONES;
export const BONE_NAMES = Object.keys(BONES) as BoneName[];
/** The right palm. */
export const PALM = new THREE.Vector3(0.59, 0.57, 0.04);

type Role = 'base' | 'outfit' | 'hair' | 'beard' | 'hat' | 'accessory' | 'charm';
const OUTFITS = new Set(['haori', 'happi', 'hakama', 'kimono', 'yukata', 'kitsune_robe', 'starlight_robe']);
const part = (name: string) => `${graphicsAssets}/spiriti/${name}.glb`;

/** The files a spirit is made of. Hats and what it holds are still those of the first spirits. */
export function spiritFiles(agent: AgentView): { role: Role; url: string }[] {
  const { hair, beard } = agent.look;
  const files: { role: Role; url: string }[] = [
    { role: 'base', url: part('base') },
    { role: 'outfit', url: part(`outfit-${OUTFITS.has(agent.outfit ?? '') ? agent.outfit : 'haori'}`) },
  ];
  if (hair !== 'bald') files.push({ role: 'hair', url: part(`hair-${hair}-2`) });
  if (beard !== 'none') files.push({ role: 'beard', url: part(`beard-${beard}`) });
  for (const [role, key] of [['hat', `copricapi/${agent.head}`], ['accessory', `accessori/${agent.accessory}`], ['charm', agent.level === 0 ? 'extra/ofuda' : '']] as const) {
    const url = graphicAsset(key);
    if (url) files.push({ role, url });
  }
  return files;
}

export interface SpiritShape {
  geometry: THREE.BufferGeometry;
  /** Textured or see-through pieces, each on its bone. */
  kept: { geometry: THREE.BufferGeometry; material: THREE.Material; bone: BoneName }[];
}

/** Hats that cover the top of the head: the hair under them is pressed down to this height. */
const COVER: Readonly<Record<string, number>> = { kasa: 2.24, isle_daruma: 2.24, isle_lantern: 2.24, isle_kabuto: 2.27, path_momiji_mushroom: 2.26, path_yuki_rabbit: 2.24, path_sakura_hat: 2.27, isle_frog: 2.26 };
const HAT = new THREE.Vector3(0, 1.81, -0.03);
/** Hats made for the first head, moved to where they sit on this one: right, up, forward, and how much larger. */
const FIT: Readonly<Record<string, readonly [number, number, number, number]>> = {
  kasa: [0, -0.15, 0, 1.06], kitsune_mask: [-0.075, 0.02, -0.02, 1], festival_mask: [0.05, 0.04, -0.02, 1], cat_ears: [0, 0.05, 0, 1], oni_horns: [0, 0.05, 0, 1], hachimaki: [0, 0.03, 0, 1.06], halo: [0, 0.06, 0, 1],
};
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
  const cover = COVER[agent.head ?? ''] ?? Infinity;
  const pieces: THREE.BufferGeometry[] = [];
  const cloth: THREE.BufferGeometry[] = [];
  const kept: SpiritShape['kept'] = [];
  for (const { role, scene } of files) {
    scene.updateMatrixWorld(true);
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      if (role === 'hat' || role === 'accessory' || role === 'charm') {
        const name = String(node.userData.name ?? node.name);
        if (role === 'charm' && !/Ofuda/.test(name.replace('Testa Ofuda', ''))) return;
        const matrix = node.matrixWorld.clone();
        if (role === 'hat') {
          const [x, y, z, size] = FIT[agent.head ?? ''] ?? [0, 0, 0, 1];
          matrix.premultiply(new THREE.Matrix4().makeScale(size, size, size)).premultiply(new THREE.Matrix4().makeTranslation(HAT.x + x, HAT.y + y, HAT.z + z));
        }
        if (role === 'accessory') matrix.premultiply(new THREE.Matrix4().makeTranslation(PALM));
        const bone: BoneName = role === 'accessory' ? 'foreR' : 'head';
        if (canPaint(node.material) && node.geometry.hasAttribute('normal')) pieces.push(rigid(node.geometry, matrix, node.material, bone));
        else kept.push({ geometry: node.geometry.clone().applyMatrix4(matrix.premultiply(new THREE.Matrix4().makeTranslation(-BONES[bone][1], -BONES[bone][2], -BONES[bone][3]))), material: node.material, bone });
        return;
      }
      const piece = sculpted(node.geometry, (node.material as THREE.Material).name, cover);
      pieces.push(piece);
      if (role === 'outfit') cloth.push(piece);
    });
  }
  // What was drawn in code for this body: hats, masks, things in the hand.
  for (const { geometry, color, roughness = 1, metalness = 0, glow = '#000000', shine = 1, bone = 'head' } of wornParts(agent)) {
    pieces.push(rigid(geometry, new THREE.Matrix4(), new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: glow, emissiveIntensity: shine, vertexColors: geometry.hasAttribute('color') }), bone));
    geometry.dispose();
  }
  if (agent.stitch && (agent.outfit ?? 'haori') === 'haori') pieces.push(...sewn(agent.stitch, cloth));
  const seal = rankSeal(agent);
  if (seal) pieces.push(...seal);
  const geometry = mergeGeometries(pieces)!;
  for (const piece of pieces) piece.dispose();
  // Arms, hair and skirts leave the shape they were sculpted in: one generous ball.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 2.1);
  return { geometry, kept };
}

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

/** A piece sculpted for this skeleton. */
function sculpted(source: THREE.BufferGeometry, kindName: string, cover: number) {
  const p = source.getAttribute('position'), n = source.getAttribute('normal'), c = source.getAttribute('color'), f = source.getAttribute('_flow');
  const j = source.getAttribute('skinIndex'), w = source.getAttribute('skinWeight');
  const kind = KIND[kindName as keyof typeof KIND] ?? KIND.cloth;
  const a = blank(p.count);
  const hair = kind === KIND.hair, skin = kind === KIND.skin || kind === KIND.face;
  const mul = hair ? hairTone : skin ? skinTone : null;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) / 8192;
    if (hair && y > cover - 0.06) y = cover - 0.06 + (y - cover + 0.06) * 0.12;
    a.position.set([p.getX(i) / 8192, y, p.getZ(i) / 8192], i * 3);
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
