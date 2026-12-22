import * as THREE from 'three';
import { authored, canPaint, makePaint, paintGeometry, type PaintRecipe, type Piece } from './painted';

/**
 * The pets and the familiars were authored as statues: many small pieces and no skeleton. Here each piece is recognised (by
 * its name, by the node it hangs from, or by where it is) and gets a bone: legs, head, ears, tail, wings. The whole animal
 * stays one mesh with one shared material, so it weighs as before. How the bones move is in petMotion.ts.
 */

export type Build = 'paws' | 'sitter' | 'hopper' | 'bird' | 'dragon' | 'koi' | 'wisp';

export const BONES = ['root', 'body', 'head', 'tail', 'tip', 'frontL', 'frontR', 'backL', 'backR', 'earL', 'earR', 'wingL', 'wingR', 'eyes'] as const;
export type BoneName = (typeof BONES)[number];
const AT = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<BoneName, number>;
const PARENT: Record<BoneName, BoneName | null> = {
  root: null, body: 'root', head: 'body', tail: 'body', tip: 'tail', frontL: 'root', frontR: 'root', backL: 'root', backR: 'root',
  earL: 'head', earR: 'head', wingL: 'body', wingR: 'body', eyes: 'head',
};

const BUILDS: Record<string, Build> = {
  'familiar:cat': 'paws', 'familiar:fox': 'paws', 'familiar:deer': 'paws', 'pet:neko': 'paws', 'pet:shiba': 'paws', 'pet:kitsune': 'paws', 'pet:ltd_snow_fox': 'paws',
  'familiar:tanuki': 'sitter', 'pet:tanuki': 'sitter', 'pet:ltd_silver_tanuki': 'sitter', 'pet:red_panda': 'sitter',
  'familiar:rabbit': 'hopper', 'pet:moon_rabbit': 'hopper', 'pet:ltd_sakura_rabbit': 'hopper',
  'familiar:crane': 'bird', 'familiar:crow': 'bird', 'pet:ltd_lucky_crane': 'bird', 'pet:ltd_uguisu': 'bird',
  'pet:baby_dragon': 'dragon', 'familiar:koi': 'koi', 'familiar:wisp': 'wisp',
};
/** How an animal is made, or nothing when the model is not an animal that moves. */
export const buildOf = (model: string): Build | undefined => BUILDS[model.split(':', 2).join(':')];

type Part = 'body' | 'neck' | 'head' | 'eye' | 'ear' | 'tail' | 'wing' | 'leg' | 'foot' | 'arm';

const TAIL = /\bcoda\b|tail/i;
const WING = /^(penna|nervatura|membrana) dell.ala|^pinna pettorale|^lingua della fiamma|wing/i;
const EAR = /^(orecchi|conca|padiglione|interno|punta dell.orecchio)|ear[LR]/i;
const LEG = /^(zampa|punta della zampa|piede|pedino|zoccolo|dito|braccio)|paw[LR]/i;
const NECK = /^(collo|bavaglio)/i;
const HEAD = /^(testa|contorno|pupilla|luccichio|guanci|baff|naso|bocca|muso|musetto|macchia sulla fronte|mascherina|lentiggine|becco|linea del becco|ciuffo|corona|occhio|riflesso|palco|ramificazione|sopracciglio|sorriso|segno sulla|corno|punta del corno|narice|bacca|gambo|zona intorno)|head/i;
const EYE = /^(occhio|pupilla|luccichio|contorno dell.occhio|riflesso(?! del pendente))/i;
const LEAF = /foglia/i;

/** Pieces with no name of their own hang from the nodes of the old clips. */
const nameless = /^(mesh[_ ]\d+)?$/;
const NODES = /^(pet|uguisu)-(head|tail|ear[LR]|paw[LR]|wing[LR])$/;

const box3 = new THREE.Box3();
const point = new THREE.Vector3();

/** Separate the shapes that were merged only because they share a color. */
function shells(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const p = geometry.attributes.position!;
  const leader = Int32Array.from({ length: p.count }, (_, i) => i);
  const find = (i: number): number => {
    while (leader[i] !== i) i = leader[i] = leader[leader[i]!]!;
    return i;
  };
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    const other = seen.get(key);
    if (other === undefined) seen.set(key, i);
    else leader[find(i)] = find(other);
  }
  const index = geometry.index;
  const corners = index?.count ?? p.count;
  const corner = (k: number) => (index ? index.getX(k) : k);
  for (let k = 0; k < corners; k += 3) {
    leader[find(corner(k + 1))] = find(corner(k));
    leader[find(corner(k + 2))] = find(corner(k));
  }
  const groups = new Map<number, number[]>();
  for (let k = 0; k < corners; k++) {
    const of = find(corner(k));
    const list = groups.get(of);
    if (list) list.push(corner(k));
    else groups.set(of, [corner(k)]);
  }
  if (groups.size < 2) return [geometry];
  return [...groups.values()].map((list) => {
    const order = [...new Set(list)];
    const place = new Map(order.map((v, i) => [v, i]));
    const shell = new THREE.BufferGeometry();
    for (const [name, from] of Object.entries(geometry.attributes)) {
      const to = new Float32Array(order.length * from.itemSize);
      order.forEach((v, i) => { for (let c = 0; c < from.itemSize; c++) to[i * from.itemSize + c] = from.getComponent(v, c); });
      shell.setAttribute(name, new THREE.BufferAttribute(to, from.itemSize));
    }
    shell.setIndex(list.map((v) => place.get(v)!));
    return shell;
  });
}

interface Bit {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  material: THREE.Material;
  name: string;
  part: Part;
  /** -1 left, 1 right as the model stores them (x). */
  side: number;
  box: THREE.Box3;
  mid: THREE.Vector3;
}

export interface Anatomy {
  build: Build;
  /** Where each bone turns, in the space of the model. */
  pivots: Record<BoneName, THREE.Vector3>;
  height: number;
  /** From the hips to the ground. */
  leg: number;
  parts: ReadonlySet<Part>;
}

/** What moves: any animal with these bones (petMotion.ts). */
export interface PetFrame {
  readonly root: THREE.Group;
  readonly bones: Record<BoneName, THREE.Bone>;
  /** Bones only some have: elbows and hocks (`frontLb`), the end of the tail (`end`), more tails (`tail2`, `tip2`...). */
  readonly more?: ReadonlyMap<string, THREE.Bone>;
  readonly shape: Anatomy;
  rest(name: BoneName, out?: THREE.Vector3): THREE.Vector3;
  detail?(far: boolean): void;
}

interface Pattern extends Anatomy {
  meshes: { geometry: THREE.BufferGeometry; side: THREE.Side }[];
  /** Pieces that keep their own material (glass, light): each hangs from one bone. */
  kept: { geometry: THREE.BufferGeometry; material: THREE.Material; bone: BoneName }[];
}

function dissect(scene: THREE.Object3D): Bit[] {
  scene.updateMatrixWorld(true);
  const toRoot = scene.matrixWorld.clone().invert();
  const bits: Bit[] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const own = authored(o);
    let name = own;
    let bare = nameless.test(own);
    for (let up: THREE.Object3D | null = o; up && up !== scene.parent; up = up.parent)
      if (NODES.test(up.name)) {
        name = up.name;
        bare = true;
        break;
      }
    const matrix = toRoot.clone().multiply(o.matrixWorld);
    for (const geometry of bare || own.endsWith('-body') ? shells(o.geometry) : [o.geometry]) {
      const box = new THREE.Box3();
      const p = geometry.attributes.position!;
      for (let i = 0; i < p.count; i++) box.expandByPoint(point.fromBufferAttribute(p, i).applyMatrix4(matrix));
      const part: Part = TAIL.test(name) ? 'tail' : WING.test(name) ? 'wing' : LEAF.test(name) ? 'body' : EAR.test(name) ? 'ear' : LEG.test(name) ? 'leg'
        : NECK.test(name) ? 'neck' : HEAD.test(name) && !/pendente|spirito/i.test(name) ? 'head' : 'body';
      bits.push({ geometry, matrix, material: o.material, name, part, side: 0, box, mid: box.getCenter(new THREE.Vector3()) });
    }
  });
  return bits;
}

/** How light the paint of a piece is, 0 black. */
function shade({ geometry, material }: Bit): number {
  const { r, g, b } = (material as THREE.MeshStandardMaterial).color ?? { r: 1, g: 1, b: 1 };
  const own = (material as THREE.MeshStandardMaterial).vertexColors ? geometry.attributes.color : undefined;
  let light = 1;
  if (own) {
    light = 0;
    for (let i = 0; i < own.count; i++) light += (own.getX(i) + own.getY(i) + own.getZ(i)) / 3 / own.count;
  }
  return (r * 0.3 + g * 0.6 + b * 0.1) * light;
}

const boxOf = (bits: readonly Bit[]) => bits.reduce((all, b) => all.union(b.box), new THREE.Box3());
const { smoothstep, clamp } = THREE.MathUtils;

/** What every piece is, now that the whole animal is known. */
function recognise(bits: Bit[], build: Build) {
  const all = boxOf(bits);
  const tall = all.max.y - all.min.y;
  const skull = boxOf(bits.filter((b) => b.part === 'head'));
  const head = skull.isEmpty() ? null : skull;
  const middle = head ? (head.min.x + head.max.x) / 2 : (all.min.x + all.max.x) / 2;
  const headTall = head ? head.max.y - head.min.y : 0;
  const bulk = (b: THREE.Box3) => (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z);
  for (const b of bits) {
    const off = b.mid.x - middle;
    if (head && b.part === 'head' && build !== 'bird' && NODES.test(b.name) && b.mid.y > head.min.y + headTall * 0.62 && Math.abs(off) > headTall * 0.12) b.part = 'ear';
    else if (head && b.part === 'body' && build !== 'wisp' && build !== 'koi') {
      // The berry on the red panda, whiskers, leaves: on the head, whatever they hung from.
      const inside = b.mid.y > head.min.y + headTall * 0.25 && b.mid.z > head.min.z && bulk(b.box) < bulk(head) * 0.25;
      if (inside) b.part = b.mid.y > head.min.y + headTall * 0.92 && Math.abs(off) > headTall * 0.12 ? 'ear' : 'head';
      else if (b.box.min.y - all.min.y < tall * 0.05 && b.box.max.y - all.min.y < tall * (build === 'bird' ? 0.36 : 0.3)) b.part = 'leg';
      else if (build === 'bird' && NODES.test(b.name) === false && b.box.min.y - all.min.y > tall * 0.3 && Math.abs(off) > tall * 0.15) b.part = 'wing';
    }
    b.side = off < 0 ? -1 : 1;
  }
  // Two models were glued badly: the spines of the dragon float over its back, a piece of the smile of the shiba over its nose.
  const torso = bits.reduce<Bit | null>((big, b) => (b.part === 'body' && (!big || bulk(b.box) > bulk(big.box)) ? b : big), null);
  const wing = (side: number) => boxOf(bits.filter((b) => b.part === 'wing' && b.side === side));
  const inner = [wing(-1).max.x, wing(1).min.x] as const;
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]!;
    if (head && nameless.test(b.name) && (b.part === 'body' || b.part === 'head') && b.mid.z > head.max.z) bits.splice(i, 1);
    else if (build === 'dragon' && torso && b.part === 'wing') {
      // Its wings were left beside it, not on its back.
      const gap = middle + b.side * ((torso.box.max.x - torso.box.min.x) * 0.4) - inner[b.side < 0 ? 0 : 1];
      b.matrix = new THREE.Matrix4().makeTranslation(gap, 0, 0).multiply(b.matrix);
      b.box.translate(point.set(gap, 0, 0));
      b.mid.x += gap;
    }
    else if (build === 'dragon' && torso && b.part === 'body' && b.box.min.y > torso.box.max.y) {
      const { min, max } = torso.box;
      const along = clamp((b.mid.z - (min.z + max.z) / 2) / ((max.z - min.z) / 2), -1, 1);
      const back = (min.y + max.y) / 2 + ((max.y - min.y) / 2) * Math.sqrt(1 - along * along);
      const drop = back - b.box.min.y - tall * 0.03;
      b.matrix = new THREE.Matrix4().makeTranslation(0, drop, 0).multiply(b.matrix);
      b.box.translate(point.set(0, drop, 0));
      b.mid.y += drop;
    }
  }
  if (head && build !== 'koi') {
    // Eyes close and blink: by name, or the dark spots on both sides of the face with the lights on them.
    const low = head.min.y + headTall * (build === 'dragon' ? 0.3 : 0.2);
    const dark = bits.filter((b) => b.part === 'head' && (EYE.test(b.name) || (NODES.test(b.name) && shade(b) < 0.1 && b.mid.y > low && Math.abs(b.mid.x - middle) > headTall * 0.06 && bulk(b.box) < bulk(head) * 0.02)));
    for (const b of bits)
      if (dark.includes(b)) b.part = 'eye';
      else if (b.part === 'head' && NODES.test(b.name) && dark.some((eye) => bulk(b.box) < bulk(eye.box) && box3.copy(eye.box).expandByScalar(headTall * 0.03).containsPoint(b.mid))) b.part = 'eye';
  }
  let legs = bits.filter((b) => b.part === 'leg');
  if (legs.length && (build === 'sitter' || build === 'hopper' || build === 'dragon')) {
    // Seated on their feet: what is higher up, in front and on one side is an arm.
    const ground = Math.min(...legs.map((b) => b.box.min.y));
    for (const b of bits)
      if (b.part === 'leg') b.part = b.box.min.y > ground + tall * 0.08 ? 'arm' : 'foot';
      else if (b.part === 'body' && b.box.min.y > ground + tall * 0.1 && b.box.max.y < ground + tall * 0.55 && b.mid.z > 0 &&
        Math.abs(b.mid.x - middle) > tall * 0.07 && b.box.max.x - b.box.min.x < tall * 0.25 && b.box.max.y - b.box.min.y > tall * 0.15) b.part = 'arm';
  }
  legs = bits.filter((b) => b.part === 'leg');
  const paws = boxOf(legs);
  const waist = (paws.min.z + paws.max.z) / 2;
  const four = build === 'paws';
  const bone = (b: Bit): BoneName => {
    const s = b.side < 0 ? 'L' : 'R';
    switch (b.part) {
      case 'leg': return four && b.mid.z > waist ? `front${s}` : `back${s}`;
      case 'foot': return `back${s}`;
      case 'arm': return `front${s}`;
      case 'ear': return `ear${s}`;
      case 'wing': return `wing${s}`;
      case 'neck': return 'head';
      case 'eye': return 'eyes';
      default: return b.part;
    }
  };
  return { all, tall, bone };
}

const patterns = new WeakMap<THREE.Object3D, Map<string, Pattern>>();

/** The animal cut into bones, ready to be copied. Same scene and same key, same shapes. */
export function petPattern(scene: THREE.Object3D, build: Build, { key, tint }: Pick<PaintRecipe, 'key' | 'tint'>): Pattern {
  let versions = patterns.get(scene);
  if (!versions) patterns.set(scene, versions = new Map());
  const known = versions.get(key);
  if (known) return known;

  const bits = dissect(scene);
  const { all, tall, bone } = recognise(bits, build);
  const boxes = new Map<BoneName, THREE.Box3>();
  for (const b of bits) boxes.set(bone(b), (boxes.get(bone(b)) ?? new THREE.Box3()).union(b.box));
  const middle = new THREE.Vector3();
  (boxes.get('body') ?? all).getCenter(middle);

  const pivots = Object.fromEntries(BONES.map((n) => [n, middle.clone()])) as Record<BoneName, THREE.Vector3>;
  pivots.root.set(middle.x, all.min.y, middle.z);
  let leg = tall * 0.2;
  for (const side of ['L', 'R'] as const) {
    const front = boxes.get(`front${side}`);
    const back = boxes.get(`back${side}`);
    if (front) {
      front.getCenter(pivots[`front${side}`]);
      pivots[`front${side}`].y = front.max.y - (front.max.y - front.min.y) * 0.16;
    }
    if (back) {
      back.getCenter(pivots[`back${side}`]);
      pivots[`back${side}`].y = back.max.y - (back.max.y - back.min.y) * 0.16;
      leg = pivots[`back${side}`].y - back.min.y;
      if (build === 'sitter' || build === 'hopper') pivots[`back${side}`].set(pivots[`back${side}`].x, (back.min.y + back.max.y) / 2, back.min.z + (back.max.z - back.min.z) * 0.2);
    }
    const ear = boxes.get(`ear${side}`);
    if (ear) {
      ear.getCenter(pivots[`ear${side}`]);
      pivots[`ear${side}`].y = ear.min.y + (ear.max.y - ear.min.y) * 0.12;
    }
    const wing = boxes.get(`wing${side}`);
    if (wing) {
      wing.getCenter(pivots[`wing${side}`]);
      const inner = side === 'L' ? wing.max.x : wing.min.x;
      // Folded feathers hang from the shoulder; open wings, fins and flames grow outwards.
      if (build === 'bird') pivots[`wing${side}`].set(inner + (wing.min.x + wing.max.x - 2 * inner) * 0.3, wing.max.y - tall * 0.02, pivots[`wing${side}`].z);
      else pivots[`wing${side}`].set(inner, build === 'wisp' ? wing.min.y : build === 'koi' ? wing.max.y : pivots[`wing${side}`].y, pivots[`wing${side}`].z);
    }
  }
  const torso = boxes.get('body') ?? all;
  // An animal on four legs sits down turning on its shoulders; the others lean on their base.
  if (build === 'paws') pivots.body.set(middle.x, pivots.frontL.y, pivots.frontL.z);
  else if (build === 'bird' || build === 'dragon' || build === 'koi') pivots.body.copy(middle);
  else pivots.body.set(middle.x, torso.min.y, middle.z);
  const head = boxes.get('head');
  const necks = bits.filter((b) => b.part === 'neck');
  const throat = boxOf(necks);
  if (head) {
    const skull = boxOf(bits.filter((b) => b.part === 'head'));
    skull.getCenter(pivots.head);
    boxes.get('eyes')?.getCenter(pivots.eyes);
    pivots.head.y = skull.min.y + (skull.max.y - skull.min.y) * 0.14;
    pivots.head.z = skull.min.z + (skull.max.z - skull.min.z) * 0.4;
    if (necks.length) {
      pivots.head.set(pivots.head.x, throat.min.y + (throat.max.y - throat.min.y) * 0.3, throat.min.z + (throat.max.z - throat.min.z) * 0.4);
    }
  }
  if (build === 'koi') pivots.head.set(middle.x, middle.y, middle.z + (all.max.z - middle.z) * 0.25);

  // The tail bends in two places: near the body, and halfway.
  const from = new THREE.Vector3(middle.x, middle.y, torso.min.z + (torso.max.z - torso.min.z) * 0.12);
  let reach = 0;
  let near = Infinity;
  const each = (use: (p: THREE.Vector3) => void) => {
    for (const b of bits) if (b.part === 'tail') {
      const p = b.geometry.attributes.position!;
      for (let i = 0; i < p.count; i++) use(point.fromBufferAttribute(p, i).applyMatrix4(b.matrix));
    }
  };
  const base = from.clone();
  each((p) => { const d = p.distanceTo(from); if (d < near) { near = d; base.copy(p); } });
  each((p) => { reach = Math.max(reach, p.distanceTo(base)); });
  if (build === 'koi') { base.set(middle.x, middle.y, middle.z - (middle.z - torso.min.z) * 0.35); reach = base.z - all.min.z; }
  if (build === 'wisp') { base.set(middle.x, all.min.y + tall * 0.42, middle.z); reach = all.max.y - base.y; }
  pivots.tail.copy(base);
  const half = new THREE.Vector3();
  let counted = 0;
  each((p) => { const s = p.distanceTo(base) / reach; if (s > 0.4 && s < 0.6) { half.add(p); counted++; } });
  if (counted) pivots.tip.copy(half.divideScalar(counted));
  else if (build === 'koi') pivots.tip.set(base.x, base.y, base.z - reach * 0.5);
  else pivots.tip.set(base.x, base.y + reach * 0.5, base.z);

  /** Bone and share of a second bone for one point of one piece. */
  const share = (b: Bit, p: THREE.Vector3): [BoneName, BoneName, number] => {
    const main = bone(b);
    if (build === 'wisp' && main === 'body') {
      const s = clamp((p.y - base.y) / reach, 0, 1);
      return s < 0.45 ? ['body', 'tail', smoothstep(s, 0, 0.45)] : ['tail', 'tip', smoothstep(s, 0.45, 0.9)];
    }
    if (build === 'koi' && (main === 'body' || main === 'head' || main === 'eyes')) {
      if (/scia|bolla/i.test(b.name)) return ['root', 'root', 0];
      if (p.z > middle.z) return ['body', 'head', smoothstep(p.z, middle.z, all.max.z)];
      if (p.z > pivots.tip.z) return ['body', 'tail', smoothstep(p.z, middle.z, pivots.tip.z)];
      return ['tail', 'tip', smoothstep(p.z, pivots.tip.z, all.min.z)];
    }
    if (main === 'tail') return ['tail', 'tip', smoothstep(p.distanceTo(base) / reach, 0.3, 0.72)];
    if (b.part === 'neck') return ['body', 'head', smoothstep(p.y, throat.min.y, throat.min.y + (throat.max.y - throat.min.y) * 0.55)];
    return [main, main, 0];
  };

  const pattern: Pattern = { build, pivots, height: tall, leg, parts: new Set(bits.map((b) => b.part)), meshes: [], kept: [] };
  const groups = new Map<THREE.Side, { pieces: Piece[]; of: Bit[] }>();
  for (const b of bits) {
    if (!canPaint(b.material)) {
      const pivot = pivots[bone(b)];
      const geometry = b.geometry.clone().applyMatrix4(b.matrix.clone().premultiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)));
      pattern.kept.push({ geometry, material: b.material, bone: bone(b) });
      continue;
    }
    const group = groups.get(b.material.side) ?? { pieces: [], of: [] };
    groups.set(b.material.side, group);
    group.pieces.push({ geometry: b.geometry, matrix: b.matrix, material: tint?.(b.material) ?? b.material, pane: [0, -1] });
    group.of.push(b);
  }
  for (const [side, { pieces, of }] of groups) {
    const geometry = paintGeometry(pieces);
    const starts = geometry.userData.starts as number[];
    const p = geometry.attributes.position!;
    const bones = new Uint8Array(p.count * 4);
    const weights = new Float32Array(p.count * 4);
    let piece = 0;
    for (let i = 0; i < p.count; i++) {
      while (piece + 1 < starts.length && starts[piece + 1]! <= i) piece++;
      const [a, b, w] = share(of[piece]!, point.fromBufferAttribute(p, i));
      bones[i * 4] = AT[a];
      bones[i * 4 + 1] = AT[b];
      weights[i * 4] = 1 - w;
      weights[i * 4 + 1] = w;
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    // Paws and wings leave the shape it was authored in: one generous ball.
    all.getCenter(point);
    geometry.boundingSphere = new THREE.Sphere(point.clone(), all.getSize(new THREE.Vector3()).length() * 0.75);
    pattern.meshes.push({ geometry, side });
  }
  versions.set(key, pattern);
  return pattern;
}

/** Skinned pieces have their own copy of the shared paint, or the renderer would swap programs at every pet it draws. */
const coats = new Map<THREE.Side, THREE.MeshStandardMaterial>();
function coat(side: THREE.Side) {
  let material = coats.get(side);
  if (!material) coats.set(side, material = makePaint({ side }));
  return material;
}

const ray = new THREE.Ray();
const back = new THREE.Matrix4();
const hit = new THREE.Vector3();

/** One animal with its own bones. */
export class PetBody implements PetFrame {
  readonly root = new THREE.Group();
  readonly bones: Record<BoneName, THREE.Bone>;
  readonly shape: Anatomy;
  private readonly skeleton: THREE.Skeleton;

  constructor(pattern: Pattern, { castShadow, receiveShadow, youth = 0 }: { castShadow: boolean; receiveShadow: boolean; youth?: number }) {
    this.shape = pattern;
    const list = BONES.map((name) => {
      const bone = new THREE.Bone();
      bone.name = name;
      return bone;
    });
    this.bones = Object.fromEntries(BONES.map((n, i) => [n, list[i]!])) as Record<BoneName, THREE.Bone>;
    for (const name of BONES) {
      const up = PARENT[name];
      this.bones[name].position.copy(this.rest(name));
      (up ? this.bones[up] : this.root).add(this.bones[name]);
    }
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list, BONES.map((n) => new THREE.Matrix4().makeTranslation(-pattern.pivots[n].x, -pattern.pivots[n].y, -pattern.pivots[n].z)));
    for (const { geometry, side } of pattern.meshes) {
      const mesh = new THREE.SkinnedMesh(geometry, coat(side));
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.boundingSphere = geometry.boundingSphere!;
      mesh.computeBoundingSphere = () => {};
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      // Bending thousands of points under every finger is slow, and a ball is easier to touch.
      mesh.raycast = (caster, hits) => {
        ray.copy(caster.ray).applyMatrix4(back.copy(mesh.matrixWorld).invert());
        box3.setFromCenterAndSize(point.copy(geometry.boundingSphere!.center), hit.setScalar(pattern.height));
        if (!ray.intersectBox(box3, hit)) return;
        hit.applyMatrix4(mesh.matrixWorld);
        hits.push({ distance: caster.ray.origin.distanceTo(hit), point: hit.clone(), object: mesh });
      };
      this.root.add(mesh);
    }
    for (const { geometry, material, bone } of pattern.kept) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = castShadow && !material.transparent;
      mesh.receiveShadow = receiveShadow;
      mesh.raycast = () => {};
      this.bones[bone].add(mesh);
    }
    // Young animals have bigger heads.
    this.bones.head.scale.setScalar(1 + youth * 0.16);
  }

  /** Where a bone is attached when nothing moves, seen from the bone it hangs from. */
  rest(name: BoneName, out = new THREE.Vector3()): THREE.Vector3 {
    const up = PARENT[name];
    out.copy(this.shape.pivots[name]);
    return up ? out.sub(this.shape.pivots[up]) : out;
  }

  dispose() {
    this.skeleton.dispose();
  }
}

