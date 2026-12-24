import * as THREE from 'three';
import { graphicsAssets } from './graphics';
import { ownShadow } from './shadowInk';
import { townLight } from './townLight';
import { BONES, type Anatomy, type BoneName, type Build, type PetFrame } from './petRig';

/**
 * The animals sculpted in code (scripts/creatures): one skin with its bones, one picture, one draw call each. Eyes, collars
 * and whiskers are in the same mesh; the eyes are drawn here, so they stay sharp and blink.
 */

/** Model of the game → file, and the version to raise when it is sculpted again (files are cached for a year). */
const FILES: Record<string, string> = {
  'pet:neko': 'neko', 'pet:kitsune': 'kitsune', 'pet:shiba': 'shiba', 'pet:tanuki': 'tanuki', 'pet:red_panda': 'red_panda', 'pet:moon_rabbit': 'moon_rabbit',
  'pet:ltd_snow_fox': 'ltd_snow_fox', 'pet:ltd_silver_tanuki': 'ltd_silver_tanuki', 'pet:ltd_sakura_rabbit': 'ltd_sakura_rabbit',
  'familiar:fox': 'fox', 'familiar:fox:legend': 'fox-legend', 'familiar:cat': 'cat', 'familiar:cat:legend': 'cat-legend',
  'familiar:deer': 'deer', 'familiar:deer:legend': 'deer-legend', 'familiar:tanuki': 'tanuki-ai', 'familiar:tanuki:legend': 'tanuki-legend',
  'pet:baby_dragon': 'baby_dragon', 'pet:ltd_lucky_crane': 'ltd_lucky_crane', 'pet:ltd_uguisu': 'ltd_uguisu',
  'familiar:crane': 'crane', 'familiar:crane:legend': 'crane-legend', 'familiar:crow': 'crow', 'familiar:crow:legend': 'crow-legend',
  'familiar:koi': 'koi', 'familiar:koi:legend': 'koi-legend', 'familiar:wisp': 'wisp', 'familiar:wisp:legend': 'wisp-legend',
  'yokai:bakeneko': 'yokai-bakeneko', 'yokai:kappa': 'yokai-kappa', 'yokai:tengu': 'yokai-tengu',
  'yokai:nurikabe': 'yokai-nurikabe', 'yokai:jorogumo': 'yokai-jorogumo', 'yokai:umibozu': 'yokai-umibozu', 'isle:ghost': 'ghost',
  'foe:lantern': 'pit-lantern', 'foe:umbrella': 'pit-umbrella', 'foe:wisp': 'pit-wisp', 'foe:armour': 'pit-armour', 'foe:crow': 'pit-crow',
  'foe:spider': 'pit-spider', 'foe:oni_red': 'pit-oni-red', 'foe:oni_blue': 'pit-oni-blue',
  // For dungeons still to come: no floor of today's pagoda calls them.
  'foe:jelly': 'deep-jelly', 'foe:drowned': 'deep-drowned', 'foe:shark': 'deep-shark', 'foe:shell': 'deep-shell', 'foe:heike': 'deep-heike',
  'foe:bones': 'bone-bones', 'foe:weasel': 'bone-weasel', 'foe:cloth': 'bone-cloth', 'foe:tree': 'bone-tree', 'foe:gasha': 'bone-gasha',
  'foe:wheel': 'peak-wheel', 'foe:statue': 'peak-statue', 'foe:thunder': 'peak-thunder', 'foe:rat': 'peak-rat', 'foe:orochi': 'peak-orochi',
  'foe:fugu': 'deep-fugu', 'foe:octopus': 'deep-octopus', 'foe:well': 'bone-well', 'foe:rider': 'bone-rider', 'foe:drum': 'peak-drum', 'foe:fujin': 'peak-fujin',
  'host:suzu': 'host-suzu', 'host:ren': 'host-ren', 'host:nami': 'host-nami', 'host:kumo': 'host-kumo', 'host:traveler': 'traveler',
  'familiar:rabbit': 'rabbit', 'familiar:rabbit:legend': 'rabbit-legend',
};
for (const fish of ['medaka', 'carp', 'namazu', 'yamame', 'koi', 'dragon_koi', 'wakasagi', 'ayu', 'kajika', 'iwana', 'amago', 'sakura_masu', 'sawagani', 'kame', 'ebi', 'hotaru_ika',
  'awa', 'kirisame', 'takeuo', 'chochin', 'raigyo', 'hanabira', 'tsukiei', 'yukidama', 'kumojira', 'ryugu']) FILES[`fish:${fish}`] = `fish-${fish}`;
const VERSION: Record<string, number> = Object.fromEntries([
  'pit-oni-blue', 'pit-oni-red', 'pit-armour', 'pit-crow', 'pit-wisp', 'pit-spider', 'yokai-jorogumo', 'yokai-tengu', 'crane', 'crane-legend', 'crow', 'crow-legend',
  'neko', 'kitsune', 'shiba', 'tanuki', 'red_panda', 'moon_rabbit', 'ltd_snow_fox', 'ltd_silver_tanuki', 'ltd_sakura_rabbit', 'fox', 'fox-legend', 'cat', 'cat-legend', 'deer', 'deer-legend', 'tanuki-ai', 'tanuki-legend', 'rabbit', 'rabbit-legend',
  'yokai-kappa', 'yokai-bakeneko', 'yokai-umibozu', 'yokai-nurikabe', 'wisp-legend', 'ltd_lucky_crane', 'ltd_uguisu', 'fish-kumojira', 'fish-ebi', 'fish-kame', 'fish-kirisame', 'fish-hotaru_ika',
].map((file) => [file, 2]));
for (const fish of ['carp', 'koi', 'medaka', 'dragon_koi', 'raigyo', 'kirisame', 'yamame', 'amago', 'iwana', 'sakura_masu', 'wakasagi', 'ayu']) VERSION[`fish-${fish}`] = (VERSION[`fish-${fish}`] ?? 1) + 1;
for (const file of ['baby_dragon', 'yokai-jorogumo', 'yokai-tengu', 'pit-armour', 'pit-crow', 'pit-oni-red', 'pit-oni-blue', 'pit-umbrella', 'pit-lantern', 'pit-wisp']) VERSION[file] = 3;
VERSION['pit-crow'] = 4;

/** `stone` and `ghost`: how the animals look in the graveyard. */
export type Finish = 'stone' | 'ghost';
export interface CreatureLook { url: string; tint: string | null; finish?: Finish }

/** The sculpted animal for a model of the game: `pet:neko`, `familiar:fox:#f08a4b`, `familiar:fox:#f08a4b:legend`, `familiar:fox:#f08a4b::ghost`; `pet:neko:in` (indoors) is the same animal. */
export function creatureFor(model: string): CreatureLook | null {
  const [space, id, color, form, finish] = model.split(':');
  const file = FILES[`${space}:${id}${form ? `:${form}` : ''}`] ?? FILES[`${space}:${id}`];
  if (!file) return null;
  const version = VERSION[file];
  return { url: `${graphicsAssets}/creature/${file}.glb${version ? `?v=${version}` : ''}`, tint: color?.startsWith('#') ? color : null, finish: finish as Finish | undefined };
}

const VERTEX = /* glsl */ `
attribute vec4 color; attribute vec4 _fx;
varying vec4 vOwn; varying vec4 vFx; varying float vShut;
`;
const FRAGMENT = /* glsl */ `
varying vec4 vOwn; varying vec4 vFx; varying float vShut;
uniform vec4 uTint; uniform vec4 uSilk; uniform float uFinish;
float shineOf, roughOf, metalOf, fuzzOf;

/** One eye: q in its own circle. Dark rim, iris lit from below, round or thin pupil, lights; the lid comes down from above. */
vec3 creatureEye(vec2 q, vec3 iris, vec3 lid, float thin, float shut) {
  float w = fwidth(q.y) + .012, r = length(q);
  vec3 ink = vec3(.018, .010, .014);
  float inner = 1. - smoothstep(.86 - w, .86 + w, length(q * vec2(1., .985) + vec2(0., .015)));
  vec3 c = mix(iris * .16, iris, smoothstep(.62, -.62, q.y));
  c += iris * .75 * smoothstep(.62, .0, length((q - vec2(0., -.52)) / vec2(.86, .62)));
  // Threads of the iris, from the pupil to its dark ring, and a light that gathers at the bottom.
  float turn_ = atan(q.y, q.x), fine = 1. - smoothstep(.02, .07, w);
  float thread_ = .5 + .5 * sin(turn_ * 23. + 2.2 * sin(turn_ * 7.) + r * 5.);
  c *= mix(1., .80 + .46 * thread_ * thread_, fine * smoothstep(.30, .55, r));
  c += (iris * .9 + vec3(.05)) * exp(-pow(length((q - vec2(0., -.58)) / vec2(.46, .20)), 2.) * 1.3) * .8;
  c *= mix(1., .30, smoothstep(.64, .86, r));
  vec2 hole = q / mix(vec2(.50, .53), vec2(.17, .66), thin);
  c = mix(c, ink, 1. - smoothstep(1. - w * 2.2, 1. + w * 2.2, length(hole)));
  float light = 1. - smoothstep(.225 - w, .225 + w, length((q - vec2(.27, .37)) * vec2(1., .86)));
  light += .85 * (1. - smoothstep(.10 - w, .10 + w, length(q - vec2(-.31, -.30))));
  light += .5 * (1. - smoothstep(.05 - w, .05 + w, length(q - vec2(-.12, -.50))));
  c = mix(c, vec3(1.), min(light, 1.));
  c = mix(ink, c, inner);
  // The edge of the lid: high and curved when open, a smile when closed.
  float edge = mix(1.05 - .1 * q.x * q.x, -.28 + .34 * q.x * q.x, shut);
  float over = smoothstep(edge - w, edge + w, q.y) * step(.02, shut);
  float under = smoothstep(w, -w, q.y - (-.36 + .34 * q.x * q.x)) * smoothstep(.6, .95, shut);
  vec3 skin = lid;
  float lash = (1. - smoothstep(.055, .055 + w * 1.5, abs(q.y - edge))) * step(r, .97) * step(.02, shut);
  c = mix(c, skin, max(over, under));
  return mix(c, ink, lash);
}
`;

/** Seconds of the fires: set by who draws them. */
const fireClock = { value: 0 };
/**
 * Tongues of living fire (`fire()` in scripts/creatures/beast.py): plain parts with roughness 1 that keep in the place of the metal how far
 * they are from the root. White at the heart, darker where they turn away from the eye, frayed and always moving at the tip.
 */
const FIRE = /* glsl */ `
varying vec3 vPlace; uniform float uFireTime;
float fireChance(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float fireNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.);
  return mix(mix(mix(fireChance(i), fireChance(i + o.yxx), f.x), mix(fireChance(i + o.xyx), fireChance(i + o.yyx), f.x), f.y),
    mix(mix(fireChance(i + o.xxy), fireChance(i + o.yxy), f.x), mix(fireChance(i + o.xyy), fireChance(i + o.yyy), f.x), f.y), f.z);
}
`;
const BURN = /* glsl */ `
        float burns = step(.25, vFx.x) * step(vFx.x, .75) * step(.985, vFx.y) * step(.7, vFx.z) * step(.01, vFx.w), heat = 0.;
        if (burns > .5) {
          float way = clamp((vFx.w / .55 - .06) / .94, 0., 1.);
          vec3 q = vPlace * 13. + vec3(way * 1.5, -uFireTime * 4.2, uFireTime * .7);
          float lick = fireNoise(q) * .62 + fireNoise(q * 2.3 + 7.) * .38;
          if (lick < way * way * 1.02 - .08) discard;
          float face = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          heat = clamp(face * (1.02 - way * .95) + (lick - .5) * 1.25, 0., 1.);
          vec3 full = vOwn.rgb * mix(vec3(1.), vOwn.rgb, .55), cool = full * vOwn.rgb * .62, hot = min(vOwn.rgb * 1.25 + .16, vec3(1.));
          surface = mix(mix(cool, full, smoothstep(.05, .45, heat)), hot, smoothstep(.55, 1., heat));
          roughOf = 1.; metalOf = 0.; shineOf = .74;
        }`;

/** The paint of the sculpted animals. `tint`: colour of the owner's AI; `silk`: the shine of a pet its human loves (1 or 2). */
function makeCoat(map: THREE.Texture, bump: THREE.Texture | null, tint: string | null, silk: number, finish?: Finish, burning = false) {
  const material = new THREE.MeshStandardMaterial({ map, normalMap: bump, roughness: 1, metalness: 0 });
  const own = new THREE.Color(tint ?? '#ffffff');
  const thread = new THREE.Color(silk === 2 ? '#ffbc52' : '#7ee9ef');
  const uTint = { value: new THREE.Vector4(own.r, own.g, own.b, tint ? 1 : 0) };
  const uSilk = { value: new THREE.Vector4(thread.r, thread.g, thread.b, silk ? (silk === 2 ? 0.11 : 0.07) : 0) };
  const uFinish = { value: finish === 'stone' ? 1 : finish === 'ghost' ? 2 : 0 };
  material.transparent = finish === 'ghost';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTint, uSilk, uFinish, uFireTime: fireClock });
    shader.vertexShader = VERTEX + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vOwn = color; vFx = _fx; vShut = 0.;
      #ifdef USE_SKINNING
        if (_fx.x > .75) {
          // The bone of the eyes moves nothing: how flat it is says how closed they are.
          mat4 lids = getBoneMatrix(skinIndex.y), skull = getBoneMatrix(skinIndex.x);
          vShut = clamp((1. - length(lids[1].xyz) / length(skull[1].xyz)) / .87, 0., 1.);
        }
      #endif`);
    shader.fragmentShader = FRAGMENT + shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 texel = texture2D(map, vMapUv);
        vec3 coat = mix(texel.rgb, texel.rgb * uTint.rgb, clamp((texel.a - .7) / .3, 0., 1.) * uTint.a);
        float lit = clamp((.69 - texel.a) / .19, 0., 1.);
        shineOf = 0.; metalOf = 0.; roughOf = .9; fuzzOf = 0.;
        // The painted hairs stand out from the colour around them (the same picture, blurred), tuft by tuft.
        if (vFx.x < .25) {
          vec3 wide = texture2D(map, vMapUv, 3.).rgb;
          float hair = dot(texel.rgb - wide, vec3(.3, .55, .15)) / (dot(wide, vec3(.3, .55, .15)) + .12);
          coat *= 1. + clamp(hair, -.40, .45) * .85 * vFx.w;
          // Deep in the fur the colour is fuller.
          coat = mix(coat, coat * coat / max(dot(coat, vec3(.34)), .05), clamp(-hair * 1.4, 0., .35) * vFx.w);
        }
        vec3 surface = coat;
        if (vFx.x < .25) { shineOf = max(lit, vFx.z); roughOf = vFx.y; fuzzOf = vFx.w; }
        else if (vFx.x < .75) {
          surface = mix(vOwn.rgb, vOwn.rgb * uTint.rgb, vOwn.a * uTint.a);
          roughOf = vFx.y; shineOf = vFx.z; metalOf = vFx.w;
        } else {
          surface = creatureEye(vFx.yz * 2. - 1., vOwn.rgb, coat, vFx.w, vShut);
          roughOf = mix(.14, .85, vShut);
        }
        surface = mix(surface, uSilk.rgb, uSilk.w * fuzzOf);${burning ? BURN : ''}
        if (uFinish > .5) {
          float grey = dot(surface, vec3(.3, .55, .15));
          metalOf = 0.; roughOf = .95; fuzzOf = 0.;
          // Carved: only light and dark are left, with a little moss. Or a spirit of its own colour, that gives light.
          if (uFinish < 1.5) { surface = mix(vec3(.20, .215, .23), vec3(.52, .54, .56), sqrt(grey)); shineOf = 0.; }
          else { surface = mix(mix(uTint.rgb, vec3(.80, .92, 1.), .45), surface, .45) * (.55 + .6 * sqrt(grey)); shineOf = .75; }
        }
        diffuseColor.rgb *= surface;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughOf, min(roughOf, .57), step(.001, uSilk.w));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalOf;')
      .replace('#include <normal_fragment_maps>', `vec3 smoothNormal = normal;
        #include <normal_fragment_maps>
        if (vFx.x > .25) normal = smoothNormal;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * shineOf * 1.15 + uSilk.rgb * uSilk.w * fuzzOf;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        // Fur catches the light at its edge.
        float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.6) * fuzzOf;
        outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * rim * .95;
        // A ghost is thin in the middle and bright at its edge.
        if (uFinish > 1.5) {
          float veil = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 1.6);
          outgoingLight += mix(uTint.rgb, vec3(.8, .95, 1.), .6) * veil * .7;
          diffuseColor.a = .66 + .30 * veil;
        }
        #include <opaque_fragment>`);
    if (burning) {
      shader.vertexShader = 'varying vec3 vPlace;\n' + shader.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvPlace = transformed;');
      shader.fragmentShader = FIRE + shader.fragmentShader;
    }
    townLight(shader);
  };
  material.customProgramCacheKey = () => (burning ? 'creature-fire' : 'creature');
  return material;
}

/** One material for each picture, colour and shine: animals of the same kind share it. Never dispose it. */
const coats = new WeakMap<THREE.Texture, Map<string, THREE.MeshStandardMaterial>>();
function coatFor(authored: THREE.MeshStandardMaterial, tint: string | null, silk: number, finish?: Finish) {
  const map = authored.map!;
  let kinds = coats.get(map);
  if (!kinds) {
    coats.set(map, kinds = new Map());
    map.anisotropy = 4;
  }
  const key = `${tint}|${silk}|${finish ?? ''}`;
  let material = kinds.get(key);
  if (!material) kinds.set(key, material = makeCoat(map, authored.normalMap, tint, silk, finish, !!authored.userData.fire));
  return material;
}

const ray = new THREE.Ray();
const back = new THREE.Matrix4();
const hit = new THREE.Vector3();
const box = new THREE.Box3();
const anatomies = new WeakMap<THREE.Object3D, Anatomy>();

function anatomyOf(scene: THREE.Object3D, build: Build): Anatomy {
  let shape = anatomies.get(scene);
  if (shape) return shape;
  scene.updateMatrixWorld(true);
  const hip = scene.getObjectByName('backL') ?? scene.getObjectByName('body')!;
  const skin = scene.getObjectByName('skin') as THREE.SkinnedMesh;
  const size = new THREE.Box3().setFromBufferAttribute(skin.geometry.getAttribute('position') as THREE.BufferAttribute);
  // The points are kept small in the file: the matrices of the skeleton give them their size back.
  const scale = new THREE.Vector3().setFromMatrixScale(skin.skeleton.boneInverses[0]!).x;
  // Fish are sculpted round their middle, everything else stands on the ground.
  const swims = size.min.y < -size.max.y * 0.4;
  shape = {
    build, middle: swims ? 0 : 0.5, height: (size.max.y - (swims ? size.min.y : Math.max(0, size.min.y))) * scale, leg: Math.max(0.02, new THREE.Vector3().setFromMatrixPosition(hip.matrixWorld).y),
  };
  anatomies.set(scene, shape);
  return shape;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Wings are sculpted wide open. Folded, those of birds turn down along the side, the hand goes back under the arm and everything is
 * smaller; those of dragons go back. `open` 0..1, `power`: how wide each beat is, `flap`: where in the beat.
 */
export function foldWings({ bones, more, shape }: Pick<PetFrame, 'bones' | 'more' | 'shape'>, open: number, power: number, flap: number) {
  const bird = shape.build === 'bird';
  if ((!bird && shape.build !== 'dragon') || !more.has('wingLb')) return false;
  const shut = 1 - open;
  for (const side of [-1, 1]) {
    const arm = side < 0 ? bones.wingL : bones.wingR;
    const hand = more.get(side < 0 ? 'wingLb' : 'wingRb')!;
    const beat = power * Math.sin(flap);
    // The hand comes after the arm, like a whip.
    const late = power * Math.sin(flap - 0.9);
    if (bird) {
      arm.rotation.set(0, side * shut * 0.42, side * (beat * 0.62 + open * 0.1 - shut * 1.36), 'ZYX');
      arm.scale.setScalar(lerp(0.66, 1, open));
      hand.rotation.set(0, side * shut * 1.12, side * late * 0.5, 'ZYX');
    } else if (more.has('frontLb')) {
      // Who stands like a man (the tengu) wears them on the back: feathers down, the elbow up.
      arm.rotation.set(-1.32 + open * 0.3, side * shut * 0.14, side * (shut * 0.55 + open * 0.34 + beat * 0.55), 'ZYX');
      arm.scale.setScalar(lerp(0.9, 1.1, open));
      hand.rotation.set(0, side * (shut * 1.25 - open * 0.08), side * late * 0.45, 'ZYX');
    } else {
      arm.rotation.set(0, side * shut * 0.75, side * (open * 0.12 + beat * 0.62 - shut * 0.25));
      arm.scale.setScalar(lerp(0.86, 1.12, open));
      hand.rotation.set(0, side * shut * 0.55, side * late * 0.45);
    }
  }
  return true;
}

/** One animal with its own bones, copied from the loaded one. */
export class CreatureBody implements PetFrame {
  readonly root = new THREE.Group();
  readonly bones: Record<BoneName, THREE.Bone>;
  readonly more = new Map<string, THREE.Bone>();
  readonly shape: Anatomy;
  readonly near: THREE.SkinnedMesh;
  readonly far: THREE.SkinnedMesh;
  private readonly skeleton: THREE.Skeleton;
  private readonly origins: Record<BoneName, THREE.Vector3>;

  constructor(scene: THREE.Object3D, build: Build, { tint, finish, silk = 0, youth = 0, castShadow, receiveShadow }: { tint: string | null; finish?: Finish; silk?: number; youth?: number; castShadow: boolean; receiveShadow: boolean }) {
    this.shape = anatomyOf(scene, build);
    const source = scene.getObjectByName('skin') as THREE.SkinnedMesh;
    const light = scene.getObjectByName('far') as THREE.SkinnedMesh;
    const copies = new Map<THREE.Object3D, THREE.Bone>();
    const list = source.skeleton.bones.map((from) => {
      const bone = new THREE.Bone();
      bone.name = from.name;
      bone.position.copy(from.position);
      copies.set(from, bone);
      this.more.set(from.name, bone);
      return bone;
    });
    for (const [from, bone] of copies) (copies.get(from.parent!) ?? this.root).add(bone);
    this.bones = Object.fromEntries(BONES.map((n) => {
      const bone = this.more.get(n) ?? new THREE.Bone();
      this.more.delete(n);
      return [n, bone];
    })) as Record<BoneName, THREE.Bone>;
    this.origins = Object.fromEntries(BONES.map((n) => [n, this.bones[n].position.clone()])) as Record<BoneName, THREE.Vector3>;
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list, source.skeleton.boneInverses);
    const material = coatFor(source.material as THREE.MeshStandardMaterial, tint, silk, finish);
    const { height, middle } = this.shape;
    const ball = new THREE.Sphere(new THREE.Vector3(0, height * middle, 0), middle ? height * 1.25 : Math.max(0.75, height));
    const make = (geometry: THREE.BufferGeometry) => {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.boundingSphere = ball;
      mesh.computeBoundingSphere = () => {};
      mesh.castShadow = castShadow;
      ownShadow(mesh);
      mesh.receiveShadow = receiveShadow;
      // Bending thousands of points under every finger is slow, and a box is easier to touch.
      mesh.raycast = (caster, hits) => {
        if (!mesh.visible) return;
        ray.copy(caster.ray).applyMatrix4(back.copy(mesh.matrixWorld).invert());
        box.setFromCenterAndSize(ball.center, hit.setScalar(middle ? height * 1.1 : 0.9));
        if (!ray.intersectBox(box, hit)) return;
        hit.applyMatrix4(mesh.matrixWorld);
        hits.push({ distance: caster.ray.origin.distanceTo(hit), point: hit.clone(), object: mesh });
      };
      if ((source.material as THREE.Material).userData.fire) mesh.onBeforeRender = () => { fireClock.value = (performance.now() / 1000) % 900; };
      this.root.add(mesh);
      return mesh;
    };
    this.near = make(source.geometry);
    this.far = make(light.geometry);
    this.far.visible = false;
    // Young animals have bigger heads.
    this.bones.head.scale.setScalar(1 + youth * 0.16);
    foldWings(this, 0, 0, 0);
  }

  rest(name: BoneName, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.origins[name]);
  }

  /** Far away a fifth of the triangles is enough. */
  detail(far: boolean) {
    if (this.far.visible === far) return;
    this.far.visible = far;
    this.near.visible = !far;
  }

  dispose() {
    this.skeleton.dispose();
  }
}
