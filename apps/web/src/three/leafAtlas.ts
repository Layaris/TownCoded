import * as THREE from 'three';
import { seeded } from './voxel';
import { townLight } from './townLight';

/**
 * The picture all the foliage of the town is cut out of: sprays of cherry flowers, leaves, maples, needles. Drawn once
 * by the page itself, nothing to download. A crown is a few hundred small squares that carry one of these sprays, bent
 * around a cloud: thousands of leaves with their own outline for a handful of triangles.
 *
 * Red is light and shade inside the spray, green is where there is a leaf, blue is the heart of the flowers. The paint of
 * the vertices gives the colour. Eight squares, 4 by 2; the last one is full: trunks, stones and everything that is not
 * a leaf stand there, so that a whole tree is one mesh and one draw call. `scripts/scenery/kit.py` (`TILES`) knows the same places.
 */
export const TILE = 256;
const COLS = 4, ROWS = 2;
/** Every place that is not a leaf points here. */
export const SOLID: readonly [number, number] = [3.5 / COLS, 1.5 / ROWS];
/** The tile of small round leaves, for hedges and bushes. */
export const SMALL_LEAVES = 5;
/** A place on a tile: u from left to right, v from the tip down to the stalk. */
export const cutLeaf = (tile: number, u: number, v: number): [number, number] =>
  [(tile % COLS + .01 + u * .98) / COLS, (Math.floor(tile / COLS) + .01 + v * .98) / ROWS];
/** In a shader: 1 on a leaf, 0 on wood and stone. */
export const IS_LEAF = '(1. - step(.755, uv.x) * step(.51, uv.y))';

type Pen = CanvasRenderingContext2D;
const ink = (light: number, heart = 0) => `rgb(${Math.round(THREE.MathUtils.clamp(light, 0, 1) * 255)},255,${Math.round(heart * 255)})`;

/** A cherry flower with five notched petals, seen a little from the side. */
function flower(pen: Pen, x: number, y: number, r: number, turn: number, light: number, lean: number) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(lean * 7);
  pen.scale(1, 1 - Math.abs(lean) * .45);
  pen.rotate(turn);
  // A thin shade under the flower lifts it from those behind.
  for (let i = 0; i < 5; i++) {
    pen.rotate(Math.PI * 2 / 5);
    const petal = new Path2D();
    petal.moveTo(0, 0);
    petal.bezierCurveTo(r * .34, -r * .16, r * .52, -r * .72, r * .22, -r * .98);
    petal.quadraticCurveTo(r * .08, -r * 1.02, 0, -r * .84);
    petal.quadraticCurveTo(-r * .08, -r * 1.02, -r * .22, -r * .98);
    petal.bezierCurveTo(-r * .52, -r * .72, -r * .34, -r * .16, 0, 0);
    const wash = pen.createRadialGradient(0, 0, r * .08, 0, 0, r);
    wash.addColorStop(0, ink(light - .20, .75));
    wash.addColorStop(.30, ink(light - .05, .22));
    wash.addColorStop(.62, ink(light + .07, .02));
    wash.addColorStop(1, ink(light + .16));
    pen.fillStyle = wash;
    pen.fill(petal);
    pen.strokeStyle = ink(light - .17, .12);
    pen.lineWidth = Math.max(1, r * .035);
    pen.stroke(petal);
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, d = r * (.16 + .13 * ((i * 7) % 3));
    pen.fillStyle = ink(1, .55);
    pen.beginPath();
    pen.arc(Math.cos(a) * d, Math.sin(a) * d, r * .042, 0, 7);
    pen.fill();
  }
  pen.restore();
}

/** A leaf from its stalk (0,0) to its tip (0,-l), with a vein and one half lighter than the other. */
function leaf(pen: Pen, x: number, y: number, l: number, wide: number, turn: number, light: number, belly = .42) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  const w = l * wide;
  for (const s of [-1, 1]) {
    const half = new Path2D();
    half.moveTo(0, 0);
    half.bezierCurveTo(w * s, -l * belly * .55, w * s * .95, -l * (belly + .28), 0, -l);
    half.closePath();
    const wash = pen.createLinearGradient(0, 0, 0, -l);
    const k = light + s * .055;
    wash.addColorStop(0, ink(k - .22));
    wash.addColorStop(.5, ink(k));
    wash.addColorStop(1, ink(k + .14));
    pen.fillStyle = wash;
    pen.fill(half);
  }
  pen.strokeStyle = ink(light + .16);
  pen.lineWidth = Math.max(1, l * .022);
  pen.beginPath();
  pen.moveTo(0, -l * .06);
  pen.lineTo(0, -l * .8);
  pen.stroke();
  pen.restore();
}

function maple(pen: Pen, x: number, y: number, r: number, turn: number, light: number) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  const tips = [-2.25, -1.42, -.72, 0, .72, 1.42, 2.25], long = [.55, .86, .98, 1.06, .98, .86, .55];
  const shape = new Path2D();
  const at = (a: number, d: number): [number, number] => [Math.sin(a) * d * r, -Math.cos(a) * d * r];
  shape.moveTo(...at(Math.PI, .14));
  tips.forEach((a, i) => {
    const l = long[i]!;
    shape.quadraticCurveTo(...at(a - .20, l * .52), ...at(a, l));
    shape.quadraticCurveTo(...at(a + .20, l * .52), ...at(i < 6 ? (a + tips[i + 1]!) / 2 : Math.PI, i < 6 ? .36 : .14));
  });
  const wash = pen.createRadialGradient(0, 0, 0, 0, 0, r);
  wash.addColorStop(0, ink(light - .14));
  wash.addColorStop(1, ink(light + .16));
  pen.fillStyle = wash;
  pen.fill(shape);
  pen.strokeStyle = ink(light + .20);
  pen.lineWidth = Math.max(1, r * .03);
  pen.beginPath();
  tips.forEach((a, i) => { pen.moveTo(0, 0); pen.lineTo(...at(a, long[i]! * .78)); });
  pen.stroke();
  pen.restore();
}

/** Needles along a twig that goes up. */
function bough(pen: Pen, x: number, y: number, l: number, turn: number, light: number, random: () => number, thick = 1) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.lineCap = 'round';
  const n = Math.round(l / 3.1);
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < n; i++) {
    const k = i / n, side = i % 2 ? 1 : -1;
    const reach = l * (.27 * (1 - k) ** .7 + .07) * (.85 + random() * .3) * (layer ? .74 : 1);
    const lean = (.62 + random() * .3) * side * (1 - k * .55);
    pen.strokeStyle = ink(light - .20 + layer * .20 + k * .20 + random() * .10);
    pen.lineWidth = (layer ? 3.6 : 4.8) * thick;
    pen.beginPath();
    pen.moveTo(0, -k * l * .92);
    pen.quadraticCurveTo(Math.sin(lean) * reach * .6, -k * l * .92 - Math.cos(lean) * reach * .5, Math.sin(lean) * reach, -k * l * .92 - Math.cos(lean) * reach * .86);
    pen.stroke();
  }
  pen.restore();
}

/** Things scattered inside a round cloud with a loose edge: those of the edge first, the light ones of the middle last. */
function spray(random: () => number, count: number, reach: number, put: (x: number, y: number, k: number, away: number) => void) {
  const spots = Array.from({ length: count }, (_, i) => {
    const a = i * 2.39996 + random() * .5, d = Math.sqrt((i + .5) / count);
    return { x: Math.cos(a) * d * reach, y: Math.sin(a) * d * reach, d, a };
  }).reverse();
  spots.forEach((s, i) => put(s.x, s.y, i / count, s.a));
}

function draw(pen: Pen) {
  const random = seeded('leaves of the town');
  const c = TILE / 2;
  const tiles: ((pen: Pen) => void)[] = [
    // 0: a cloud of small cherry flowers.
    () => spray(random, 46, 100, (x, y, k) => flower(pen, c + x, c + y, 21 + random() * 6, random() * 7, .42 + k * .30 + random() * .10, (random() - .5) * 1.3)),
    // 1: five large flowers and their buds.
    () => {
      spray(random, 15, 88, (x, y, k) => flower(pen, c + x, c + y, 34 + random() * 8, random() * 7, .50 + k * .26 + random() * .06, (random() - .5) * .8));
    },
    // 2: broad leaves.
    () => spray(random, 44, 84, (x, y, k, a) => leaf(pen, c + x * .92, c + y * .92, 44 + random() * 12, .36, a + Math.PI / 2 + (random() - .5) * 1.5, .34 + k * .34 + random() * .12)),
    // 3: maple leaves.
    () => spray(random, 24, 86, (x, y, k, a) => maple(pen, c + x, c + y, 36 + random() * 9, a + Math.PI / 2 + (random() - .5) * 1.3, .38 + k * .30 + random() * .12)),
    // 4: a bough of fir, from its twig at the bottom to its tip.
    () => {
      for (const [y, l, turn, light] of [[.80, .40, -.85, .34], [.80, .40, .85, .36], [.62, .37, -.72, .42], [.62, .37, .72, .44], [.44, .30, -.62, .50], [.44, .30, .62, .52]] as const) bough(pen, c, TILE * y, TILE * l, turn, light, random);
      bough(pen, c, TILE * .98, TILE * .94, 0, .60, random);
    },
    // 5: small pointed leaves, for hedges and bamboo.
    () => spray(random, 62, 92, (x, y, k, a) => leaf(pen, c + x * .9, c + y * .9, 34 + random() * 14, .20, a + Math.PI / 2 + (random() - .5) * 1.1, .34 + k * .34 + random() * .14, .3)),
    // 6: needles that open like a brush, for the pines of the gardens.
    () => {
      pen.lineCap = 'round';
      for (let i = 0; i < 260; i++) {
        const k = i / 260, a = random() * Math.PI * 2, from = random() * 46 * (1 - k * .4), l = (118 - 42 * k) * (.82 + random() * .18);
        const x = c + Math.cos(a) * from * .5, y = c + Math.sin(a) * from * .5;
        const wash = pen.createLinearGradient(x, y, c + Math.cos(a) * l, c + Math.sin(a) * l);
        wash.addColorStop(0, ink(.26 + k * .26));
        wash.addColorStop(1, ink(.50 + k * .40));
        pen.strokeStyle = wash;
        pen.lineWidth = 4.4;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(c + Math.cos(a) * l, c + Math.sin(a) * l);
        pen.stroke();
      }
    },
    // 7: full.
    () => { pen.fillStyle = 'rgb(170,255,0)'; pen.fillRect(0, 0, TILE, TILE); },
  ];
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, COLS * TILE, ROWS * TILE);
  tiles.forEach((tile, i) => {
    pen.save();
    pen.beginPath();
    pen.rect((i % COLS) * TILE + 2, Math.floor(i / COLS) * TILE + 2, TILE - 4, TILE - 4);
    if (i < 7) pen.clip();
    pen.translate((i % COLS) * TILE, Math.floor(i / COLS) * TILE);
    tile(pen);
    pen.restore();
  });
}

let atlas: THREE.Texture | undefined;
export function leafAtlas(): THREE.Texture {
  if (atlas) return atlas;
  if (typeof document === 'undefined') {
    atlas = new THREE.DataTexture(new Uint8Array([170, 255, 0, 255]), 1, 1);
    atlas.needsUpdate = true;
    return atlas;
  }
  const canvas = document.createElement('canvas');
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;
  draw(canvas.getContext('2d')!);
  atlas = new THREE.CanvasTexture(canvas);
  atlas.flipY = false;
  atlas.anisotropy = 4;
  return atlas;
}

/** Seconds of the wind in the leaves: moved by `TownLights`, still in portraits. */
export const leafClock = { value: 0 };
/** On foot: how far from the camera leaves step aside in the middle of the view, so a crown never hides who one is looking at. */
export const leafAside = { value: 0 };

/** Cuts the leaves of a material whose thin things are seen from both sides (the rings of land); gives `leafHere`. */
export const LEAF_CUT = `
      vec3 spray = texture2D(alphaMap, vAlphaMapUv).rgb;
      float leafHere = 1. - step(.755, vAlphaMapUv.x) * step(.51, vAlphaMapUv.y);
      if (leafHere > .5) {
        vec2 grainOf = fwidth(vAlphaMapUv) * vec2(1024., 512.);
        diffuseColor.a *= min(1., spray.g * (1. + .22 * max(0., log2(max(grainOf.x, grainOf.y)))));
        vec3 square = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        diffuseColor.a *= smoothstep(.10, .34, abs(dot(square, normalize(vViewPosition))));
        if (leafAside > 0.) {
          float off = length(vViewPosition.xy) / max(vViewPosition.z, .01), aside = mix(min(leafAside, 2.4), leafAside, 1. - smoothstep(.24, .52, off));
          diffuseColor.a *= smoothstep(aside * .72, aside, length(vViewPosition));
        }
        diffuseColor.rgb *= .34 + 1.02 * spray.r / max(spray.g, .25);
      }`;

/**
 * Leaves of a material that reads the picture through `alphaMap`: the wind bends them, the spray gives light and shade.
 * `cloud`: about the size of a spray, in tiles. Leaves look for the shadows that far out of the crown, so the crown is
 * shaded by what stands around it and not by the back of its own squares.
 */
export function wearLeaves(shader: THREE.WebGLProgramParametersWithUniforms, cloud: number) {
  shader.uniforms.leafClock = leafClock;
  shader.uniforms.leafCloud = { value: cloud };
  shader.uniforms.leafAside = leafAside;
  shader.vertexShader = 'uniform float leafClock, leafCloud;\nvarying vec3 vAxis;\n' + shader.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex
    .replaceAll('directionalLightShadow.shadowNormalBias', `( directionalLightShadow.shadowNormalBias + leafCloud * ${IS_LEAF} )`)).replace('#include <begin_vertex>', `#include <begin_vertex>
    {
      #ifdef USE_INSTANCING
        mat4 stands = modelMatrix * instanceMatrix;
      #else
        mat4 stands = modelMatrix;
      #endif
      // A small crown goes away all together, from the distance of its trunk: a piece at a time, its far side was left in the air.
      vec3 grown = (stands * vec4(position, 1.)).xyz, trunk = vec3(stands[3].x, grown.y, stands[3].z);
      vec3 seen = (viewMatrix * vec4(trunk, 1.)).xyz;
      vAxis = vec3(length(seen), length(seen.xy) / max(-seen.z, .01), 1. - smoothstep(1.3, 2.2, length(grown - trunk)));
      vec3 at = (modelMatrix * vec4(position, 1.)).xyz;
      float gust = sin(leafClock * .9 - at.x * .33 - at.z * .21) * .5 + .5;
      float shiver = sin(leafClock * 3.1 + at.x * 5.3 + at.y * 4.1) + sin(leafClock * 2.3 + at.z * 6.1);
      transformed += ${IS_LEAF} * (vec3(.030, -.010, .018) * gust * gust + vec3(.006, .009, .006) * shiver);
    }`);
  shader.fragmentShader = 'uniform float leafAside;\nvarying vec3 vAxis;\n' + shader.fragmentShader
    .replace('#include <alphamap_fragment>', `
      vec3 spray = texture2D(alphaMap, vAlphaMapUv).rgb;
      // Far away the gaps close instead of the leaves going thin.
      vec2 grainOf = fwidth(vAlphaMapUv) * vec2(1024., 512.);
      diffuseColor.a *= min(1., spray.g * (1. + .22 * max(0., log2(max(grainOf.x, grainOf.y)))));
      // A square seen from its side is a line, not a leaf.
      vec3 square = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      float leafHere = 1. - step(.755, vAlphaMapUv.x) * step(.51, vAlphaMapUv.y);
      // Only leaves have two faces.
      if (!gl_FrontFacing && leafHere < .5) discard;
      diffuseColor.a *= mix(1., smoothstep(.10, .34, abs(dot(square, normalize(vViewPosition)))), leafHere);
      // Leaves right in front of the eyes go thin and vanish: further away only in the middle of the view.
      // Boughs and the dark heart of a crown go a little before them: a crown without its leaves is a big ball in front of the eyes.
      if (leafAside > 0.) {
        float off = mix(length(vViewPosition.xy) / max(vViewPosition.z, .01), vAxis.y, vAxis.z), middle = 1. - smoothstep(.24, .52, off), away = mix(length(vViewPosition), vAxis.x, vAxis.z);
        float aside = mix(min(leafAside, 2.4), leafAside, middle);
        diffuseColor.a *= mix(1., smoothstep(aside * .72, aside, away), leafHere);
        float bough = aside + .6;
        if (leafHere < .5 && smoothstep(bough * .78, bough, away) < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) discard;
      }
      spray.rb /= max(spray.g, .25);
      // The dark hearts of the flowers are for who stands near: from afar they would be polka dots on the crown.
      float afar = smoothstep(1.4, 4.2, max(grainOf.x, grainOf.y)) * leafHere;
      spray.b *= 1. - .85 * afar;
      spray.r = mix(spray.r, .80, .42 * afar);
      diffuseColor.rgb *= .34 + 1.02 * spray.r;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.92, .30, .46), min(1., spray.b));`)
    // A leaf takes the light of the cloud it belongs to, whichever side it shows.
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (!gl_FrontFacing) normal = -normal;')
    // Light goes through leaves: their shade is never deep.
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1. + .45 * leafHere;');
}

/** What a material needs to cut its leaves out of the picture. */
export function cutOut(material: THREE.MeshStandardMaterial) {
  material.side = THREE.DoubleSide;
  material.alphaMap = leafAtlas();
  material.alphaTest = .42;
  material.alphaToCoverage = true;
  // The edge of a leaf covers a part of the pixel: what is behind it must stay solid, or the page shines through.
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.ZeroFactor;
  material.blendSrcAlpha = material.blendDstAlpha = THREE.OneFactor;
}

let leaves: THREE.MeshStandardMaterial | undefined;
/** Shared by the bushes made in code: colours of the vertices and of each copy. */
export function leafMaterial(): THREE.MeshStandardMaterial {
  if (leaves) return leaves;
  leaves = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  cutOut(leaves);
  leaves.onBeforeCompile = (shader) => { wearLeaves(shader, .2); townLight(shader); };
  return leaves;
}
