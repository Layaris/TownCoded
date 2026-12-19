import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prepareAsset } from './Diorama';

type Surface = { material: MeshStandardMaterial; pieces: BufferGeometry[] };

function recipe(material: MeshStandardMaterial) {
  return [
    material.roughness, material.metalness, material.side, material.shadowSide, material.blending,
    material.emissiveIntensity, material.emissive.r, material.emissive.g, material.emissive.b,
    material.flatShading, material.fog, material.depthFunc, material.depthTest, material.depthWrite,
    material.polygonOffset, material.polygonOffsetFactor, material.polygonOffsetUnits, material.toneMapped,
    material.dithering, material.colorWrite, material.envMapIntensity,
  ].join('/');
}

function paint(piece: Mesh, material: MeshStandardMaterial) {
  const source = piece.geometry;
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const vertexColor = material.vertexColors ? source.getAttribute('color') : undefined;
  const count = position.count;
  const name=String(piece.userData.name ?? piece.name);
  const face=name.startsWith('Testa Ofuda');
  const cloth=/^(Busto della veste|Manica|Gamba)/.test(name);
  const aura=piece.userData.reflectedAura as import('three').Color | undefined;
  const painted = new Float32Array(count * 4);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const { r, g, b } = material.color;
  for (let i = 0, v = 0, c = 0; i < count; i++, v += 3, c += 4) {
    positions[v] = position.getX(i);
    positions[v + 1] = position.getY(i);
    positions[v + 2] = position.getZ(i);
    normals[v] = normal.getX(i);
    normals[v + 1] = normal.getY(i);
    normals[v + 2] = normal.getZ(i);
    painted[c] = vertexColor ? r * vertexColor.getX(i) : r;
    painted[c + 1] = vertexColor ? g * vertexColor.getY(i) : g;
    painted[c + 2] = vertexColor ? b * vertexColor.getZ(i) : b;
    painted[c + 3] = vertexColor?.itemSize === 4 ? vertexColor.getW(i) : 1;
    if(face){
      // Gentle cheek relief feathered below the eyes. Preserve the freckle and eyelid contacts.
      const dx=(Math.abs(positions[v]!)-.302)/.116, dy=(positions[v+1]!-1.599)/.057;
      const cheek=Math.exp(-dx*dx-dy*dy)*Math.max(0,normals[v+2]!);
      positions[v+2]!+=.005*cheek;
      painted[c]!+=.09*cheek;
      painted[c+1]!*=1-.17*cheek;
    }
    if(cloth){
      const fold=Math.sin(positions[v+1]!*34+positions[v]!*8+positions[v+2]!*4);
      const depth=Math.min(.006, .005/piece.scale.length()) * fold;
      for(let axis=0;axis<3;axis++){
        positions[v+axis]!+=depth*normals[v+axis]!;
        painted[c+axis]!*=1+.044*fold;
      }
    }
    if(aura){
      const rim=.15*Math.abs(normals[v]!)**3 + .065*Math.max(0,-normals[v+1]!);
      painted[c]!+=rim*aura.r;
      painted[c+1]!+=rim*aura.g;
      painted[c+2]!+=rim*aura.b;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(painted, 4));
  geometry.setIndex(source.index?.clone() ?? Array.from({ length: count }, (_, i) => i));
  if (face || cloth) geometry.computeVertexNormals();
  geometry.applyMatrix4(piece.matrixWorld);
  return geometry;
}

/** Batch the tint of opaque parts within each moving joint while retaining each surface's lighting.
 * Keep index buffers and pass textured or translucent pieces through the existing preparation path.
 */
export function batchOfuda(source: Group, materials: MeshStandardMaterial[]) {
  const surfaces = new Map<string, Surface>();
  const fallback = new Group();
  source.updateMatrixWorld(true);
  for (const piece of source.children) {
    if (!(piece instanceof Mesh)) continue;
    const material = piece.material;
    const canPaint = material instanceof MeshStandardMaterial && material.type === 'MeshStandardMaterial'
      && !material.transparent && material.opacity === 1 && material.alphaTest === 0
      && !material.clippingPlanes && !Object.values(material).some(value => value?.isTexture)
      && piece.geometry.hasAttribute('normal');
    if (!canPaint) {
      fallback.add(piece.clone(false));
      continue;
    }
    const key = recipe(material);
    let surface = surfaces.get(key);
    if (!surface) {
      const mapped = material.clone();
      mapped.color.setScalar(1);
      mapped.vertexColors = true;
      surface = { material: mapped, pieces: [] };
      materials.push(mapped);
      surfaces.set(key, surface);
    }
    surface.pieces.push(paint(piece, material));
  }
  const output = prepareAsset(fallback);
  for (const { material, pieces } of surfaces.values()) {
    const geometry = pieces.length === 1 ? pieces[0]! : mergeGeometries(pieces)!;
    const mesh = new Mesh(geometry, material);
    for (const piece of pieces) if (piece !== geometry) piece.dispose();
    output.add(mesh);
  }
  return output;
}
