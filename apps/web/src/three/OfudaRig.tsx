import { Charm, Shoe } from './StrollGear';
import { Weapon } from './Weapons';
import { hatModel, isleMaterial } from './isleShapes';
import { embroidery } from './Embroidery';
import { useEffect, useLayoutEffect, useMemo, type RefObject } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RANKS, type AgentView, type FightStyle } from '@towncoded/shared';
import { spiritAura } from './SpiritAuraDesigns';
import { batchOfuda } from './OfudaBatches';
import { useReducedMotion } from './useReducedMotion';
import { hash01 } from './layout';
import { graphicAsset, newSpirits } from './graphics';
import { PALM } from './handShapes';
import { BONES } from './spiritParts';

const scale = .76;
const skinReference = new THREE.Color('#ebae8c');
const slots = ['core', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'eyes', 'curls', 'smile', 'prop'] as const;
type Slot = typeof slots[number];
type Joint = RefObject<THREE.Group | null>;
type Kind = 'base' | 'clothes' | 'hair' | 'beard' | 'hat' | 'accessory' | 'charm';

const pivots: Record<Slot, THREE.Vector3> = {
  core: new THREE.Vector3(),
  prop: new THREE.Vector3(.59,.57,.04),
  eyes: new THREE.Vector3(),
  smile: new THREE.Vector3(),
  curls: new THREE.Vector3(0, 1.81, -.03),
  leftArm: new THREE.Vector3(-.365, 1.17, -.015),
  rightArm: new THREE.Vector3(.365, 1.17, -.015),
  leftLeg: new THREE.Vector3(-.222, .774, 0),
  rightLeg: new THREE.Vector3(.222, .774, 0),
};
/** The palm, from the shoulder. */
/** The right hand, from the shoulder: things held go here. */
export const HAND = newSpirits ? new THREE.Vector3(PALM.x - BONES.rightArm[1], PALM.y - BONES.rightArm[2], PALM.z - BONES.rightArm[3]) : pivots.prop.clone().sub(pivots.rightArm);
const anchors: Partial<Record<Kind, THREE.Vector3>> = {
  hair: new THREE.Vector3(0, 1.81, -.03),
  beard: new THREE.Vector3(0, 1.81, -.03),
  hat: new THREE.Vector3(0, 1.81, -.03),
  accessory: new THREE.Vector3(.59, .57, .04),
};

function assembly(agent: AgentView): { kind: Kind; url: string }[] {
  const parts: [string, Kind][] = [
    ['catalogo/shikigami', 'base'],
    [graphicAsset('abiti/' + agent.outfit) ? 'abiti/' + agent.outfit : 'abiti/haori', 'clothes'],
    ['capelli/' + agent.look.hair, 'hair'],
    ['barbe/' + agent.look.beard, 'beard'],
    ['copricapi/' + agent.head, 'hat'],
    ['accessori/' + agent.accessory, 'accessory'],
  ];
  if (agent.level === 0) parts.push(['extra/ofuda', 'charm']);
  return parts.flatMap(([key, kind]) => {
    const url = graphicAsset(key);
    return url ? [{ kind, url }] : [];
  });
}

function joint(kind: Kind, node: THREE.Mesh, name: string): Slot {
  if (kind === 'accessory') return 'prop';
  if (kind !== 'base' && kind !== 'clothes') return 'core';
  const arm = /^(Palmo|Pollice|Manica|Orlo del polso)/.test(name);
  const leg = /^(Sandalo|Gamba|Piega degli hakama)/.test(name);
  if (!arm && !leg) return 'core';
  node.geometry.computeBoundingBox();
  const x = node.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(node.matrixWorld).x;
  return arm ? (x < 0 ? 'leftArm' : 'rightArm') : (x < 0 ? 'leftLeg' : 'rightLeg');
}

function build(agent: AgentView, matches: { kind: Kind; scene: THREE.Group }[]) {
  const groups = Object.fromEntries(slots.map(slot => [slot, new THREE.Group()])) as Record<Slot, THREE.Group>;
  const tintCache = new Map<string, THREE.MeshStandardMaterial>();
  const { skin, hairColor, eyes } = agent.look;
  const aura = agent.aura ? spiritAura(agent.aura) : null;
  const reflection = aura && new THREE.Color(aura.palette.silk);
  const skinTone = new THREE.Color(skin);
  const skinFactor = new THREE.Color(skinTone.r / skinReference.r, skinTone.g / skinReference.g, skinTone.b / skinReference.b);
  const hairTone = new THREE.Color(hairColor);
  const sourceSkin = new Set(['ebae8c','d59583','e2a38b','f0bc98','c48478','955e5f']);
  for (const { kind, scene } of matches) {
    scene.updateMatrixWorld(true);
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      const name = String(node.userData.name ?? node.name);
      if (kind === 'charm' && !/Ofuda/.test(name.replace('Testa Ofuda', ''))) return;
      const eye = kind === 'base' && /^(Contorno dell|Iride|Pupilla|Riflesso|Ciglia)/.test(name);
      const curls = kind === 'hair' && ['curly','curly_long','long','twintails','bob'].includes(agent.look.hair);
      const slot = kind === 'base' && name.startsWith('Sorriso') ? 'smile' : eye ? 'eyes' : curls ? 'curls' : joint(kind, node, name);
      const piece = node.clone(false);
      const original = node.material;
      let mode = '';
      if (original instanceof THREE.MeshStandardMaterial) {
        const matKey = original.color.getHexString();
        if (kind === 'base' && /^Iride/.test(name)) mode = 'eyes';
        else if (kind === 'base' && /^Sopracciglio/.test(name)) mode = 'brow';
        else if (kind === 'base' && (/^(Testa Ofuda|Padiglione auricolare)/.test(name) || sourceSkin.has(matKey))) mode = 'skin';
        else if ((kind === 'hair' || kind === 'beard') && !/(Spillone|Gioiello|Nastro|Corda|Gemma|Fermaglio)/i.test(name)) mode = 'hair';
        if (mode) {
          const key = original.uuid + ':' + mode;
          let mat = tintCache.get(key);
          if (!mat) {
            mat = original.clone();
            if (mode === 'skin') {
              mat.color.multiply(skinFactor);
              // Retain the selected complexion as the face turns away from the key light.
              mat.emissive.copy(mat.vertexColors ? skinTone : mat.color);
              mat.emissiveIntensity = 0.13;
            } else if (mode === 'eyes') mat.color.set(eyes).multiplyScalar(1.12);
            else {
              const { r, g, b } = original.color;
              const tone = .2126 * r + .7152 * g + .0722 * b;
              mat.color.copy(hairTone).multiplyScalar(mode === 'brow' ? .65 : .79 + 1.35 * tone);
            }
            tintCache.set(key, mat);
          }
          piece.material = mat;
        }
      }
      const offset = (anchors[kind]?.clone() ?? new THREE.Vector3()).sub(pivots[slot]);
      piece.matrix.copy(node.matrixWorld).premultiply(new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z));
      piece.matrix.decompose(piece.position, piece.quaternion, piece.scale);
      if(name.startsWith('Naso arrotondato')) piece.scale.z *= 1.14;
      if(reflection && (kind==='clothes'||kind==='hair'||kind==='hat')) piece.userData.reflectedAura=reflection;
      groups[slot].add(piece);
    });
  }
  const paint: THREE.MeshStandardMaterial[] = [];
  // An embroidered obi seal gains one petal per rank. Fit it to the actual knot of each robe.
  const knot=groups.core.children.find(o=>String(o.userData.name??o.name).replaceAll('_',' ').startsWith('Nodo frontale'));
  const ornament:THREE.BufferGeometry[]=[];
  if(agent.outfit==='haori' && agent.stitch){
    const slot=agent.stitch.placement==='sleeve'?'rightArm':'core';
    const geometry=embroidery(agent.stitch);
    const thread=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68});
    paint.push(thread);
    ornament.push(geometry);
    const strip=new THREE.Mesh(geometry,thread);
    strip.position.sub(pivots[slot]);
    groups[slot].add(strip);
    if(slot==='rightArm' && agent.stitch.pair){
      const other=strip.clone();
      other.scale.x=-1;
      other.position.x*=-1;
      groups.leftArm.add(other);
    }
  }
  if(knot && agent.level>0 && RANKS[agent.level]){
    const box=new THREE.Box3().setFromObject(knot);
    const center=box.getCenter(new THREE.Vector3());
    const radius=Math.min(.065,Math.max(.038,(box.max.x-box.min.x)*.48));
    const enamel=new THREE.MeshStandardMaterial({color:RANKS[agent.level]!.color,roughness:.51,metalness:.18});
    const brass=new THREE.MeshStandardMaterial({color:'#ffda8c',roughness:.51,metalness:.18});
    paint.push(enamel,brass);
    const petal=new THREE.SphereGeometry(1,7,4);
    ornament.push(petal);
    for(let i=0;i<=agent.level;i++){
      const angle=i*2*Math.PI/agent.level;
      const offset=i===0?0:radius*.73;
      const jewel=new THREE.Mesh(petal,i===0?brass:enamel);
      jewel.position.set(center.x-Math.sin(angle)*offset,center.y+Math.cos(angle)*offset,box.max.z+.005);
      jewel.scale.set(i===0?.39:.23,.43,.22).multiplyScalar(radius);
      jewel.rotation.z=angle;
      groups.core.add(jewel);
    }
  }
  const result = Object.fromEntries(slots.map(slot => [slot, batchOfuda(groups[slot])])) as Record<Slot, THREE.Group>;
  ornament.forEach(g=>g.dispose());
  for (const part of Object.values(result)) part.traverse(node => {
    if (node instanceof THREE.Mesh) node.receiveShadow = true;
  });
  // Scale around the middle of the existing eyes when blinking.
  const eyeCenter = new THREE.Box3().setFromObject(result.eyes).getCenter(new THREE.Vector3());
  for (const child of result.eyes.children) child.position.sub(eyeCenter);
  result.eyes.position.copy(eyeCenter);
  const mouth = new THREE.Box3().setFromObject(result.smile).getCenter(new THREE.Vector3());
  for (const child of result.smile.children) child.position.sub(mouth);
  result.smile.position.copy(mouth);
  result.prop.position.copy(pivots.prop).sub(pivots.rightArm);
  result.curls.position.copy(pivots.curls);
  return {
    result, eyeCenter,
    dispose() {
      for (const part of Object.values(result)) part.traverse(node => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
      for (const material of tintCache.values()) material.dispose();
      for (const material of paint) material.dispose();
    },
  };
}

type Portrait = ReturnType<typeof build> & { mounted: number };
const portraits = new Map<string, WeakRef<Portrait>>();

function portrait(key: string, agent: AgentView, parts: { kind: Kind; scene: THREE.Group }[]) {
  const existing = portraits.get(key)?.deref();
  if (existing) return existing;
  for (const [cached, reference] of portraits) if (!reference.deref()) portraits.delete(cached);
  const model = { ...build(agent, parts), mounted: 0 };
  portraits.set(key, new WeakRef(model));
  return model;
}

/** The hats bought with tokens are modelled in code: they sit on the head as they are, hair and all. */
export function IsleHat({ id }: { id: string | null }) {
  const hat = hatModel(id);
  return hat && <mesh geometry={hat} material={isleMaterial()} castShadow dispose={null} raycast={() => null} />;
}

/** The colour of cut stone, light where the spirit was light: hair, face and folds of the clothes can still be told apart. */
export const stone = (r: number, g: number, b: number) => 0.3 + 0.42 * Math.min(1, 0.2126 * r + 0.7152 * g + 0.0722 * b) ** 0.5;

/** The spirit carved in stone, one arm up to the sky: one geometry with painted vertices for `isleMaterial()`. */
export function useFirstStone(agent: AgentView): THREE.BufferGeometry {
  const parts = assembly(agent);
  const models = useLoader(GLTFLoader, parts.map((part) => part.url));
  const key = JSON.stringify([parts.map((p) => p.url), agent.look, agent.head]);
  const carved = useMemo(() => {
    const { result, dispose } = build(agent, models.map((model, i) => ({ scene: model.scene, kind: parts[i]!.kind })));
    const turns: Partial<Record<Slot, [number, number, number]>> = { rightArm: [0.45, 0, 2.15], leftArm: [0.25, 0, -0.5], leftLeg: [0.12, 0, -0.04], rightLeg: [-0.12, 0, 0.04] };
    const pieces: THREE.BufferGeometry[] = [];
    const add = (from: THREE.BufferGeometry, matrix: THREE.Matrix4, tint: THREE.Color, attribute: 'paint' | 'color' | null) => {
      const g = new THREE.BufferGeometry(), n = from.attributes.position!.count, own = attribute && from.attributes[attribute];
      const color = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const v = own ? stone(own.getX(i), own.getY(i), own.getZ(i)) : stone(tint.r, tint.g, tint.b);
        color.set([v, v * 1.005, v * 0.965], i * 3);
      }
      const at = new Float32Array(n * 3), up = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (const [k, get] of (['getX', 'getY', 'getZ'] as const).entries()) {
        at[i * 3 + k] = from.attributes.position![get](i);
        up[i * 3 + k] = from.attributes.normal![get](i);
      }
      g.setAttribute('position', new THREE.BufferAttribute(at, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
      g.setIndex(from.index ? Array.from(from.index.array) : Array.from({ length: n }, (_, i) => i));
      g.applyMatrix4(matrix);
      // Light from above, as on every shape of the island.
      const normal = g.attributes.normal!;
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) color[i * 3 + k]! *= 0.86 + 0.14 * normal.getY(i);
      pieces.push(g);
    };
    for (const slot of slots) {
      if (slot === 'prop') continue;
      const group = result[slot];
      if (slot in pivots && slot !== 'eyes' && slot !== 'smile') group.position.copy(pivots[slot]);
      if (turns[slot]) group.rotation.set(...turns[slot]);
      group.updateMatrixWorld(true);
      group.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || !node.geometry.attributes.normal) return;
        const m = node.material as THREE.MeshStandardMaterial;
        add(node.geometry, node.matrixWorld, m.color ?? new THREE.Color('#999'), node.geometry.attributes.paint ? 'paint' : m.vertexColors ? 'color' : null);
      });
    }
    const hat = hatModel(agent.head);
    if (hat) add(hat, new THREE.Matrix4(), new THREE.Color(), 'color');
    const whole = mergeGeometries(pieces)!.scale(scale, scale, scale);
    pieces.forEach((p) => p.dispose());
    dispose();
    return whole;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models, key]);
  useEffect(() => () => carved.dispose(), [carved]);
  return carved;
}

export function OfudaRig({ expression, walking, agent, armL, armR, legL, legR, style, holdL, holdR, castShadow }: {
  expression?: string | null; walking: RefObject<boolean>; agent: AgentView; armL: Joint; armR: Joint; legL: Joint; legR: Joint; style: FightStyle; holdL: Joint; holdR: Joint; castShadow: boolean;
}) {
  const parts = assembly(agent);
  const recipe = parts.map(part => part.url).join('|');
  const models = useLoader(GLTFLoader, parts.map(part => part.url));
  const key = [recipe, agent.outfit, JSON.stringify(agent.stitch), agent.level, agent.aura, agent.look.skin, agent.look.eyes, agent.look.hairColor, agent.look.hair].join(';');
  const assembled = useMemo(() => {
    const shared = portrait(key, agent, models.map((model, i) => ({ scene: model.scene, kind: parts[i]!.kind })));
    const result = Object.fromEntries(slots.map(slot => [slot, shared.result[slot].clone(true)])) as Record<Slot, THREE.Group>;
    return { result, shared };
  }, [models, key]);
  const phase = hash01(agent.handle)*5;
  const reducedMotion = useReducedMotion();
  const projected = useMemo(()=>new THREE.Vector3(),[]);
  useFrame(({clock,camera}, dt) => {
    projected.setFromMatrixPosition(assembled.result.eyes.matrixWorld).project(camera);
    if(Math.abs(projected.x)>1.35 || Math.abs(projected.y)>1.35 || Math.abs(projected.z)>1) return;
    const time = clock.elapsedTime + phase;
    const blink = reducedMotion ? 0 : Math.max(0,1-Math.abs((time % (4.5+phase))-.13)/.12);
    const eyes = assembled.result.eyes;
    const joy = expression === 'heart' || expression === 'cheer' || expression === 'dance';
    const rest = expression === 'sleep' || expression === 'bow';
    const tense = expression === 'think' || expression === 'sweat';
    const smile = assembled.result.smile;
    const speed = reducedMotion ? 1 : 1 - Math.exp(-12 * dt);
    smile.scale.x += ((joy ? 1.24 : tense ? .78 : 1) - smile.scale.x) * speed;
    smile.scale.y += ((joy ? 1.35 : tense ? .38 : 1) - smile.scale.y) * speed;
    eyes.scale.y = rest ? .07 : (1-.94*blink) * (joy ? .86 : 1);
    eyes.position.x = assembled.shared.eyeCenter.x + (reducedMotion ? 0 : Math.sin(time * .67) * .007);
    const hair = assembled.result.curls;
    const flowing = ['long','curly_long','twintails'].includes(agent.look.hair);
    const sway = reducedMotion ? 0 : walking.current ? Math.sin(time * 10) : joy ? Math.sin(time * 5) * .4 : 0;
    const prop = assembled.result.prop;
    prop.rotation.z=THREE.MathUtils.damp(prop.rotation.z,sway*.108,8,dt);
    prop.rotation.x=THREE.MathUtils.damp(prop.rotation.x,sway*.06,6,dt);
    hair.rotation.z = THREE.MathUtils.damp(hair.rotation.z, sway * (flowing ? .042 : .026), 12, dt);
    hair.rotation.x = THREE.MathUtils.damp(hair.rotation.x, flowing ? Math.abs(sway) * .028 : 0, 9, dt);
  });
  const joints = { leftArm: armL, rightArm: armR, leftLeg: legL, rightLeg: legR };
  useLayoutEffect(() => {
    const shared = assembled.shared;
    shared.mounted++;
    return () => {
      shared.mounted--;
      // React may reattach the same subtree in the same effect cycle.
      queueMicrotask(() => {
        if (shared.mounted !== 0 || portraits.get(key)?.deref() !== shared) return;
        shared.dispose();
        portraits.delete(key);
      });
    };
  }, [assembled, key]);
  useEffect(() => {
    // Eyes and mouth lie on the face: the head already casts their shadow.
    for (const slot of slots) assembled.result[slot].traverse(node => {
      if (node instanceof THREE.Mesh) node.castShadow = castShadow && slot !== 'eyes' && slot !== 'smile';
    });
  }, [assembled, castShadow]);

  return (
    <group name={'ofuda:' + agent.handle} scale={scale}>
      <primitive object={assembled.result.core} dispose={null} />
      <primitive name="ofuda-smile" object={assembled.result.smile} dispose={null} />
      <primitive name="ofuda-eyes" object={assembled.result.eyes} dispose={null} />
      <primitive name="ofuda-curls" object={assembled.result.curls} dispose={null} />
      <Charm id={agent.charm} position={[-.1, .95, -.36]} />
      <IsleHat id={agent.head} />
      {(Object.keys(joints) as (keyof typeof joints)[]).map(slot => (
        <group key={slot} name={slot} position={pivots[slot]} ref={joints[slot]}>
          <primitive object={assembled.result[slot]} dispose={null} />
          {(slot==='leftLeg' || slot==='rightLeg') && <Shoe id={agent.shoes} ground={-pivots[slot].y} side={slot === 'leftLeg' ? -1 : 1} />}
          {slot==='rightArm' && style==='fists' && <primitive object={assembled.result.prop} dispose={null} />}
          {style!=='fists' && (slot==='rightArm' || slot==='leftArm') && <group position={[slot==='rightArm' ? HAND.x : -HAND.x, HAND.y, HAND.z]}>
            <Weapon style={style} left={slot==='leftArm'} hold={slot==='rightArm' ? holdR : holdL} size={1/scale} />
          </group>}
        </group>
      ))}
    </group>
  );
}
