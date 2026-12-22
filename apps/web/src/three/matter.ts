import * as THREE from 'three';
import { graphicsAssets } from './graphics';

/**
 * Grain of wood, weave of straw and cloth, plaster, stone: one picture shared by homes, rooms and furniture (`scripts/homes/matter.py`),
 * a stack of squares read as layers. A vertex says where it is on the picture and which layer it is made of (`grain`), so a whole
 * house of many materials is still one mesh, one material and one draw call.
 */
const SIDE = 512;
const plain = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
plain.needsUpdate = true;
/** Until the picture comes, and without a page (tests), everything is smooth. */
export const matter: { value: THREE.DataArrayTexture } = { value: plain };
let asked = false;

/** Fetches the picture the first time something made of it is drawn. */
export function wantMatter() {
  if (asked || typeof document === 'undefined') return;
  asked = true;
  const image = new Image();
  const done = () => THREE.DefaultLoadingManager.itemEnd(image.src);
  image.onload = () => {
    const layers = Math.round(image.height / SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = SIDE;
    canvas.height = image.height;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    if (pen) {
      pen.drawImage(image, 0, 0);
      const texture = new THREE.DataArrayTexture(new Uint8Array(pen.getImageData(0, 0, SIDE, image.height).data.buffer), SIDE, SIDE, layers);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 4;
      // The numbers are kept: whoever goes from the island into a home sees them in a second canvas, which sends them to the graphics
      // card again. Thrown away after the first time, they left every home black.
      texture.needsUpdate = true;
      matter.value = texture;
    }
    done();
  };
  image.onerror = () => { asked = false; done(); };
  image.src = `${graphicsAssets}/interni/materie-v1.webp`;
  THREE.DefaultLoadingManager.itemStart(image.src);
}

/** The sheet of painted pictures: views from the windows, scrolls, the wall of the bath (`scripts/homes/views.py`). */
let sheet: THREE.Texture | null = null;
const pictures = new Map<string, THREE.MeshStandardMaterial>();
/** Material of a painted picture. Its light of its own keeps a window bright by day and a moon alive by night. */
export function pictureMaterial(look: string): THREE.MeshStandardMaterial {
  let material = pictures.get(look);
  if (!material) {
    if (!sheet) {
      sheet = typeof document === 'undefined' ? new THREE.Texture() : new THREE.TextureLoader().load(`${graphicsAssets}/interni/viste-v1.webp`);
      sheet.flipY = false;
      sheet.colorSpace = THREE.SRGBColorSpace;
      sheet.anisotropy = 4;
    }
    const light = { day: 0.42, night: 0.5, moon: 0.62 }[look] ?? 0;
    material = new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.9, vertexColors: true, name: look });
    if (light) {
      material.color.setScalar(1 - light);
      material.emissive.setScalar(light * 1.15);
      material.emissiveMap = sheet;
    }
    pictures.set(look, material);
  }
  return material;
}
/** Where each corner is on the sheet: the models carry it in the place of the grain, in steps of 1/16000. */
export function pictureMap(geometry: THREE.BufferGeometry) {
  const from = geometry.attributes._grain;
  if (!from || geometry.hasAttribute('uv')) return;
  const uv = new Float32Array(from.count * 2);
  for (let i = 0; i < from.count; i++) uv.set([from.getX(i) / 16000, from.getY(i) / 16000], i * 2);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export const GRAIN_VERTEX = 'attribute vec4 grain; varying vec3 vGrain;\n';
export const GRAIN_FRAGMENT = `uniform mediump sampler2DArray matter; varying vec3 vGrain; vec3 matterHere;
vec3 leanMatter(vec3 at, vec3 n, vec2 lean) {
  // Where the picture goes on the surface, from how it changes on the screen.
  vec3 px = dFdx(at), py = dFdy(at);
  vec2 ux = dFdx(vGrain.xy), uy = dFdy(vGrain.xy);
  vec3 a = cross(py, n), b = cross(n, px);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float big = max(dot(t, t), dot(s, s));
  return big > 0. ? normalize(n + (t * lean.x + s * lean.y) * inversesqrt(big)) : n;
}
`;
