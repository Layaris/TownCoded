import * as THREE from 'three';
import { PropertyBinding } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRAIN_FRAGMENT, GRAIN_VERTEX, matter, wantMatter } from './matter';
import { pairDetail } from './FarDetail';
import { IS_LEAF, SOLID, cutOut, wearLeaves } from './leafAtlas';
import { applyRoofSnow } from './RoofSnow';
import { handGrain } from './handGrain';
import { townLight } from './townLight';

/**
 * Almost every model of the town uses many plain colors and no textures: a townhouse has 70 materials, so 70 draw
 * calls (twice with shadows) for a single house. Here color, roughness, metalness and glow of each material move into
 * the vertices, and all those pieces become one mesh with one shared material. The picture is the same.
 *
 * Attributes: `paint` = color + roughness, `glow` = emissive light + metalness, `pane` = window order + paper order,
 * `grain` = place on the shared picture of the materials (`matter.ts`), only in models that ask for it with `_grain`,
 * `uv` = place on the picture of the leaves (`leafAtlas.ts`), only in models with foliage: the rest of them points at its full square.
 */

type Std = THREE.MeshStandardMaterial;
/** `null` keeps the material on its own (textures, water, flames...); a name puts the pieces in that layer. */
export type Layer = 'paint' | 'roof' | 'window' | 'blossom' | 'accent' | null;

export interface PaintRecipe {
  /** Same scene and same key, same painted model. Say here everything `layer` and `tint` depend on. */
  key: string;
  layer?: (material: Std) => Layer;
  /** A copy of the material with other colors, or the same one. */
  tint?: (material: Std) => Std;
  /** When each window lights up at dusk (layer `window`). */
  order?: (material: Std) => number;
  /** Nodes that move on their own: their pieces are merged inside them. */
  joints?: ReadonlySet<string>;
}

export interface Piece {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  material: Std;
  pane: [number, number];
}

const isTexture = (value: unknown) => !!(value as THREE.Texture | null)?.isTexture;
const paintable = new WeakMap<THREE.Material, boolean>();
export function canPaint(material: THREE.Material): material is Std {
  let ok = paintable.get(material);
  if (ok === undefined) {
    ok = material.type === 'MeshStandardMaterial' && !material.transparent && material.opacity === 1 && material.alphaTest === 0 &&
      material.depthWrite && material.depthTest && !material.polygonOffset && !Object.values(material).some(isTexture);
    paintable.set(material, ok);
  }
  return ok;
}

/** Sprays of leaves: the models of the scenery give them a material of this name. */
export const isLeafy = (material: THREE.Material) => material.name.startsWith('fronds');

const point = new THREE.Vector3();
const facing = new THREE.Matrix3();

/** One geometry out of many pieces, each with the look of its own material. */
export function paintGeometry(pieces: readonly Piece[], panes = false): THREE.BufferGeometry {
  const sources = pieces.map((piece) => {
    // Pieces without normals are meant to be faceted.
    if (piece.geometry.hasAttribute('normal') && !piece.material.flatShading) return piece;
    const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone();
    geometry.computeVertexNormals();
    return { ...piece, geometry };
  });
  let vertices = 0;
  let corners = 0;
  for (const { geometry } of sources) {
    vertices += geometry.attributes.position!.count;
    corners += geometry.index?.count ?? geometry.attributes.position!.count;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Int16Array(vertices * 4);
  const paint = new Float32Array(vertices * 4);
  const glow = new Float32Array(vertices * 4);
  const pane = panes ? new Float32Array(vertices * 2) : null;
  const grain = sources.some(({ geometry }) => geometry.hasAttribute('_grain')) ? new Int16Array(vertices * 4) : null;
  const leaves = sources.some(({ geometry, material }) => isLeafy(material) && geometry.hasAttribute('uv')) ? new Uint16Array(vertices * 2) : null;
  const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  let v = 0;
  let c = 0;
  /** Where each piece starts: who moves the pieces one by one reads it (petRig.ts). */
  const starts: number[] = [];
  for (const { geometry, matrix, material, pane: order } of sources) {
    starts.push(v);
    const p = geometry.attributes.position!;
    const n = geometry.attributes.normal!;
    const tint = material.vertexColors ? geometry.attributes.color : undefined;
    const { r, g, b } = material.color;
    const light = material.emissiveIntensity;
    const matter = grain ? geometry.attributes._grain : undefined;
    const spray = leaves && isLeafy(material) ? geometry.attributes.uv : undefined;
    facing.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      const at = v + i;
      point.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(position, at * 3);
      point.fromBufferAttribute(n, i).applyMatrix3(facing).normalize();
      normal[at * 4] = Math.round(point.x * 32767);
      normal[at * 4 + 1] = Math.round(point.y * 32767);
      normal[at * 4 + 2] = Math.round(point.z * 32767);
      paint[at * 4] = r * (tint?.getX(i) ?? 1);
      paint[at * 4 + 1] = g * (tint?.getY(i) ?? 1);
      paint[at * 4 + 2] = b * (tint?.getZ(i) ?? 1);
      paint[at * 4 + 3] = material.roughness;
      glow[at * 4] = material.emissive.r * light;
      glow[at * 4 + 1] = material.emissive.g * light;
      glow[at * 4 + 2] = material.emissive.b * light;
      glow[at * 4 + 3] = material.metalness;
      if (pane) pane.set(order, at * 2);
      if (leaves) {
        leaves[at * 2] = Math.round((spray?.getX(i) ?? SOLID[0]) * 65535);
        leaves[at * 2 + 1] = Math.round((spray?.getY(i) ?? SOLID[1]) * 65535);
      }
      if (matter) for (let k = 0; k < 3; k++) grain![at * 4 + k] = matter.getComponent(i, k);
    }
    const mirrored = matrix.determinant() < 0;
    const count = geometry.index?.count ?? p.count;
    for (let i = 0; i < count; i++) {
      // A mirrored piece keeps its outside outside.
      const k = mirrored && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i;
      index[c + i] = v + (geometry.index ? geometry.index.getX(k) : k);
    }
    v += p.count;
    c += count;
    if (!pieces.some((piece) => piece.geometry === geometry)) geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  merged.setAttribute('paint', packed(paint));
  merged.setAttribute('glow', packed(glow));
  if (pane) merged.setAttribute('pane', new THREE.BufferAttribute(pane, 2));
  if (grain) merged.setAttribute('grain', new THREE.BufferAttribute(grain, 4));
  if (leaves) merged.setAttribute('uv', new THREE.BufferAttribute(leaves, 2, true));
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  merged.computeBoundingSphere();
  merged.userData.starts = starts;
  return merged;
}

/** Half the memory whenever every value fits between 0 and 1. */
function packed(values: Float32Array): THREE.BufferAttribute {
  for (const value of values) if (value < 0 || value > 1) return new THREE.BufferAttribute(values, 4);
  const small = new Uint16Array(values.length);
  for (let i = 0; i < values.length; i++) small[i] = Math.round(values[i]! * 65535);
  return new THREE.BufferAttribute(small, 4, true);
}

const VERTEX = 'attribute vec4 paint; attribute vec4 glow; varying vec4 vPaint; varying vec4 vGlow;\n';
const FRAGMENT = 'varying vec4 vPaint; varying vec4 vGlow;\n';

export interface PaintLook {
  side?: THREE.Side;
  /** Strength of the glow, changed without touching the shared vertices. */
  shine?: { value: number };
  /** Windows: how dark it is outside. */
  dusk?: { value: number };
  /** Owner's color over most of the paint. */
  accent?: THREE.Color;
  /** `thin`: only its colour, for models whose edges would open if the snow had a thickness; `foot`: the same, only near the ground; `frost`: hanging grass turns white too. */
  snow?: boolean | 'thin' | 'foot' | 'frost';
  /** The geometry has `grain`: wood, straw, plaster... from the shared picture. */
  grain?: boolean;
  /** The geometry has `uv`: sprays of leaves cut out of the shared picture. */
  leafy?: boolean;
  /** Size of a spray of its leaves, in tiles. */
  cloud?: number;
  /** Leaves only: from the shade to the light, whatever their paint. */
  dye?: readonly [THREE.Color, THREE.Color];
  /** The great tree: furrows of bark and edges of moss, finer than its triangles. */
  bark?: 'green' | 'dry';
}

/**
 * Bark of a tree that stands on its own origin. The furrows run from the trunk outwards, so they climb the trunk and
 * follow roots and boughs. Only the pieces with the roughness of the bark are touched (trees.py); what is wood and what is moss is read from the paint (red against green).
 */
const BARK = `varying vec3 vBark;
  float barkDot(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float barkNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(barkDot(i), barkDot(i + vec3(1, 0, 0)), f.x), mix(barkDot(i + vec3(0, 1, 0)), barkDot(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(barkDot(i + vec3(0, 0, 1)), barkDot(i + vec3(1, 0, 1)), f.x), mix(barkDot(i + vec3(0, 1, 1)), barkDot(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float barkDeep = 0., barkIs = 0.;
  vec3 barkLean(vec3 eye, vec3 n, float h) {
    vec3 x = dFdx(eye), y = dFdy(eye), a = cross(y, n), b = cross(n, x);
    float d = dot(x, a) * (gl_FrontFacing ? 1. : -1.);
    return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b));
  }\n`;
const BARK_COLOR = `if (vBark.y > -50. && abs(vPaint.a - .77) < .012) {
    float ratio = vPaint.r / max(vPaint.g, .001), away = length(vBark.xz);
    float woody = smoothstep(.85, 1.75, ratio);
    vec3 q = vec3(vBark.xz / max(away, .12) * 7., (vBark.y - away) * 1.5);
    float wide = barkNoise(q), fine = barkNoise(q * vec3(2.6, 2.6, 2.2) + 9.), crumb = barkNoise(vBark * 34.);
    float near = 1. - smoothstep(.25, .9, length(fwidth(q)) * 2.);
    float plate = smoothstep(.06, .42, abs(wide - .5) * 1.5 + (fine - .5) * .35);
    barkIs = near;
    // Moss ends in tufts, never in the triangles of the trunk.
    float edge = 4. * woody * (1. - woody), sharp = smoothstep(.36, .64, woody + (fine - .5) * .5 + (crumb - .5) * .5);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.13, .20, .045), vec3(.24, .125, .075), sharp), edge * .85);
    barkDeep = mix(crumb * .4 + fine * .5, plate * .8 + fine * .35 + crumb * .12, woody);
    diffuseColor.rgb *= mix(1., mix(.62 + .6 * crumb, .48 + .56 * plate + .22 * fine, woody), barkIs);
  } else if (vBark.y > -50. && abs(vPaint.a - .82) < .012) {
    // The ground inside the kerb: the same tufts, dry in autumn (never the snow).
    float tuft = barkNoise(vBark * 30.) * .6 + barkNoise(vBark * 71.) * .4, wide = barkNoise(vBark * 2.3);
    barkIs = 1. - smoothstep(.02, .07, length(fwidth(vBark)));
    float grassy = smoothstep(1.05, 1.3, vPaint.g / max(vPaint.b, .001));
    barkDeep = tuft * grassy * .3;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .33, .13) * (.7 + .6 * wide), grassy * barkDry * .9);
    diffuseColor.rgb *= mix(1., (.55 + .75 * tuft) * (.85 + .3 * wide), barkIs * grassy);
  }`;

/** The material that reads the painted vertices. */
export function makePaint({ side = THREE.FrontSide, shine, dusk, accent, snow, grain, leafy, cloud = .3, dye, bark }: PaintLook = {}): Std {
  const material = new THREE.MeshStandardMaterial({ side, roughness: 1, metalness: 0 });
  if (leafy) cutOut(material);
  if (snow) applyRoofSnow(material, snow);
  if (grain) wantMatter();
  const before = snow ? material.onBeforeCompile : null;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    let head = FRAGMENT;
    let emission = 'totalEmissiveRadiance += vGlow.rgb;';
    if (shine) {
      shader.uniforms.paintShine = shine;
      head += 'uniform float paintShine;\n';
      emission = 'totalEmissiveRadiance += vGlow.rgb * paintShine;';
    }
    if (dusk) {
      shader.uniforms.paintDusk = dusk;
      head += 'uniform float paintDusk; varying vec2 vPane;\n';
      // Each pane has its own hour; panes of paper also brighten from their own threshold.
      emission = `float paneDusk = .23 + vPane.x * .043;
        vec3 paneLight = vGlow.rgb * (.09 + smoothstep(paneDusk, paneDusk + .16, paintDusk) * 1.45);
        if (vPane.y > -.5) {
          float paper = .16 + .11 * vPane.y;
          paneLight *= mix(.12, 1.1 - .24 * paper, smoothstep(.1 * paper, .48 * paper, max(paneLight.r, max(paneLight.g, paneLight.b))));
        }
        totalEmissiveRadiance += paneLight;`;
    }
    let color = 'diffuseColor.rgb *= vPaint.rgb;';
    if (accent) {
      shader.uniforms.paintAccent = { value: accent };
      head += 'uniform vec3 paintAccent;\n';
      // Pieces with grain are painted white where the owner's color goes, with folds and shade in them.
      color = grain ? 'diffuseColor.rgb *= vPaint.rgb * paintAccent;' : 'diffuseColor.rgb *= mix(vPaint.rgb, paintAccent, .83);';
    }
    if (dye) {
      shader.uniforms.leafDye = { value: dye };
      head += 'uniform vec3 leafDye[2]; varying float vDyed;\n';
      color += 'diffuseColor.rgb = mix(diffuseColor.rgb, mix(leafDye[0], leafDye[1], smoothstep(.12, .80, dot(vPaint.rgb, vec3(.37, .49, .14)))), vDyed);';
    }
    if (bark) {
      head += BARK + `const float barkDry = ${bark === 'dry' ? '1.' : '0.'};\n`;
      color += BARK_COLOR;
    }
    let rough = 'roughnessFactor = vPaint.a;';
    if (grain) {
      shader.uniforms.matter = matter;
      head += GRAIN_FRAGMENT;
      color = `matterHere = texture(matter, vGrain).rgb; ${color} diffuseColor.rgb *= 2. * matterHere.r;`;
      rough = 'roughnessFactor = clamp(vPaint.a + (.5 - matterHere.r) * .5, .06, 1.);';
    }
    shader.vertexShader = (grain ? GRAIN_VERTEX : '') + VERTEX + (dusk ? 'attribute vec2 pane; varying vec2 vPane;\n' : '') + (dye ? 'varying float vDyed;\n' : '') + (bark ? 'varying vec3 vBark;\n' : '') + shader.vertexShader.replace(
      '#include <begin_vertex>', `vPaint = paint; vGlow = glow; ${dusk ? 'vPane = pane;' : ''} ${dye ? `vDyed = ${IS_LEAF};` : ''} ${bark ? `vBark = position - vec3(.05, ${IS_LEAF} * 200., 0.);` : ''} ${grain ? 'vGrain = vec3(grain.xy * .001, grain.z);' : ''}\n#include <begin_vertex>`,
    );
    shader.fragmentShader = head + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vGlow.a;')
      .replace('#include <normal_fragment_maps>', grain ? '#include <normal_fragment_maps>\nnormal = leanMatter(-vViewPosition, normal, (matterHere.gb - .5) * 2.);' : bark ? '#include <normal_fragment_maps>\nif (barkIs > .01) normal = barkLean(-vViewPosition, normal, barkDeep * barkIs * .045);' : '#include <normal_fragment_maps>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emission}`);
    if (leafy) wearLeaves(shader, cloud);
    if (!grain && !leafy) handGrain(shader);
    townLight(shader);
  };
  const variant = `painted:${shine ? 's' : ''}${dusk ? 'd' : ''}${accent ? 'a' : ''}${snow ? (snow === true ? 'w' : snow) : ''}${grain ? 'g' : ''}${leafy ? 'l' : ''}${dye ? 'y' : ''}${bark ? `b${bark}` : ''}`;
  material.customProgramCacheKey = () => variant;
  return material;
}

const shared = new Map<string, Std>();
/** One material for all the plain paint of the town (one for what has grain, one for what has leaves). Never dispose it. */
export function paintMaterial(side: THREE.Side = THREE.FrontSide, grain = false, leafy = false): Std {
  const key = `${side}${grain}${leafy}`;
  let material = shared.get(key);
  if (!material) shared.set(key, material = makePaint({ side, grain, leafy }));
  return material;
}

/** Merge what stays on its own material, as authored. */
function keepMeshes(pieces: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; material: THREE.Material }[]): THREE.Mesh[] {
  const groups = new Map<THREE.Material, Map<string, THREE.BufferGeometry[]>>();
  for (const { geometry, matrix, material } of pieces) {
    const model = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    // Compressed models count places in small steps between -1 and 1: moved, they need real numbers.
    const place = model.attributes.position!;
    if (!(place.array instanceof Float32Array)) {
      const wide = new Float32Array(place.count * 3);
      for (let i = 0; i < place.count; i++) point.fromBufferAttribute(place, i).toArray(wide, i * 3);
      model.setAttribute('position', new THREE.BufferAttribute(wide, 3));
    }
    model.applyMatrix4(matrix);
    const kinds = groups.get(material) ?? new Map<string, THREE.BufferGeometry[]>();
    groups.set(material, kinds);
    const kind = Object.keys(model.attributes).sort().join();
    kinds.set(kind, [...(kinds.get(kind) ?? []), model]);
  }
  const out: THREE.Mesh[] = [];
  for (const [material, kinds] of groups) for (const list of kinds.values()) {
    const merged = list.length > 1 ? mergeGeometries(list) : null;
    if (merged) list.forEach((part) => part.dispose());
    for (const geometry of merged ? [merged] : list) out.push(new THREE.Mesh(geometry, material));
  }
  return out;
}

const PAPER = /^Carta (shoji|laterale)/;
export const authored = (node: THREE.Object3D) => String(node.userData.name ?? node.name).replaceAll('_', ' ');

/** Paint a model without remembering it: the caller owns the geometries. */
export function paintModel(scene: THREE.Object3D, { layer, tint, order, joints }: Omit<PaintRecipe, 'key'>): THREE.Group {
  scene.updateMatrixWorld(true);
  const root = new THREE.Group();
  const holders = new Map<THREE.Object3D, THREE.Object3D>([[scene, root]]);
  const toRoot = scene.matrixWorld.clone().invert();
  type Bucket = { layers: Map<string, { layer: Layer; side: THREE.Side; pieces: Piece[] }>; kept: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; material: THREE.Material }[] };
  const buckets = new Map<THREE.Object3D, Bucket>();
  let paper = 0;
  const visit = (node: THREE.Object3D, owner: THREE.Object3D) => {
    if (node !== scene && joints?.has(node.name)) {
      // A joint hangs from the joint above it, with everything between the two folded into its rest pose holder.
      const holder = new THREE.Group();
      holder.name = node.name;
      const parent = holders.get(owner)!;
      if (node.parent && node.parent !== owner) {
        const link = new THREE.Group();
        link.matrix.copy(owner.matrixWorld).invert().multiply(node.parent.matrixWorld).decompose(link.position, link.quaternion, link.scale);
        parent.add(link);
        link.add(holder);
      } else parent.add(holder);
      holder.position.copy(node.position);
      holder.quaternion.copy(node.quaternion);
      holder.scale.copy(node.scale);
      holders.set(node, holder);
      owner = node;
    }
    if (node instanceof THREE.Mesh && !Array.isArray(node.material)) {
      const bucket: Bucket = buckets.get(owner) ?? { layers: new Map(), kept: [] };
      buckets.set(owner, bucket);
      const matrix = (owner === scene ? toRoot.clone() : owner.matrixWorld.clone().invert()).multiply(node.matrixWorld);
      const original = node.material as THREE.Material;
      const sheet = PAPER.test(authored(node)) ? paper++ : -1;
      const kind = canPaint(original) ? layer?.(original) ?? (layer?.(original) === null ? null : 'paint') : null;
      if (kind) {
        const material = tint?.(original as Std) ?? (original as Std);
        const key = `${kind}|${material.side}`;
        const group = bucket.layers.get(key) ?? { layer: kind, side: material.side, pieces: [] };
        bucket.layers.set(key, group);
        group.pieces.push({ geometry: node.geometry, matrix, material, pane: [order?.(original as Std) ?? 0, sheet] });
      } else bucket.kept.push({ geometry: node.geometry, matrix, material: original });
    }
    for (const child of node.children) visit(child, owner);
  };
  visit(scene, scene);
  for (const [owner, { layers, kept }] of buckets) {
    const holder = holders.get(owner)!;
    for (const { layer: kind, side, pieces } of layers.values()) {
      const geometry = paintGeometry(pieces, kind === 'window');
      const mesh = new THREE.Mesh(geometry, paintMaterial(side, geometry.hasAttribute('grain'), geometry.hasAttribute('uv')));
      mesh.userData.layer = kind;
      holder.add(mesh);
    }
    for (const mesh of keepMeshes(kept)) holder.add(mesh);
  }
  return root;
}

const models = new WeakMap<THREE.Object3D, Map<string, THREE.Group>>();

/** The painted version of a loaded model. Clone it before placing it: geometries and plain materials are shared. */
export function painted(scene: THREE.Object3D, recipe: PaintRecipe): THREE.Group {
  let versions = models.get(scene);
  if (!versions) models.set(scene, versions = new Map());
  let model = versions.get(recipe.key);
  if (!model) versions.set(recipe.key, model = paintBoth(scene, recipe));
  return model;
}

const afar = new WeakMap<THREE.Object3D, THREE.Object3D | null>();
/** Models sculpted by scripts/places carry a second node with fewer triangles: take it off the scene and keep it. */
export function takeAfar(scene: THREE.Object3D): THREE.Object3D | null {
  let far = afar.get(scene);
  if (far === undefined) {
    far = scene.getObjectByName('from-afar') ?? null;
    far?.removeFromParent();
    afar.set(scene, far);
  }
  return far;
}
/** Details the coarse copy has lost, in tiles: about one pixel wide when the two are swapped. */
const AFAR_CELL = .03;
function paintBoth(scene: THREE.Object3D, recipe: PaintRecipe): THREE.Group {
  const far = takeAfar(scene);
  const model = paintModel(scene, recipe);
  if (!far) return model;
  const holder = new THREE.Group();
  holder.add(far);
  const coarse = paintModel(holder, recipe);
  const same = (a: THREE.Mesh, b: THREE.Object3D) => b instanceof THREE.Mesh && b.userData.layer === a.userData.layer && b.material === a.material;
  for (const mesh of [...model.children]) {
    const twin = mesh instanceof THREE.Mesh && coarse.children.find((other) => same(mesh, other));
    if (mesh instanceof THREE.Mesh && twin instanceof THREE.Mesh) pairDetail(mesh.geometry, twin.geometry, AFAR_CELL);
  }
  return model;
}

/** The nodes an animation moves. */
export function jointsOf(clip: THREE.AnimationClip | undefined, extra: readonly string[] = []): Set<string> {
  const names = new Set(extra);
  for (const track of clip?.tracks ?? []) names.add(PropertyBinding.parseTrackName(track.name).nodeName);
  return names;
}

/** A small model written in code: painted parts, one mesh. A `color` in the vertices shades the colour of the part. The parts' geometries are used up. */
export function paintParts(parts: readonly { geometry: THREE.BufferGeometry; color: string; roughness?: number; metalness?: number; glow?: string; shine?: number }[]) {
  const matrix = new THREE.Matrix4();
  const merged = paintGeometry(parts.map(({ geometry, color, roughness = 1, metalness = 0, glow = '#000000', shine = 1 }) => ({
    geometry, matrix, pane: [0, -1] as [number, number],
    material: new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: glow, emissiveIntensity: shine, vertexColors: geometry.hasAttribute('color') }),
  })));
  for (const { geometry } of parts) geometry.dispose();
  return merged;
}
