// What the catalogue of the graphics shows besides the items of the shop (scripts/catalogue): `?item=<kind>:<what>`.
//   glb:famigli/fox · shape:isle:bombModel · ring:igloo · vox:pet:neko · hair:bob · beard:full
//   familiar:claude · legend:claude · tack:saddle_gold · weapon:spear · clan:hall · tank:koi · crowned:isle_crown · washitsu · life:pet:neko|walk 1.2|3
import { Treasure } from '../three/Treasure';
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { DEFAULT_LOOK, FAMILIARS, TACK_BY_ID, YOKAI, type AgentView, type FightStyle, type MountLook } from '@towncoded/shared';
import { AquariumFishModel } from '../three/AquariumFishModel';
import { Character } from '../three/Character';
import { ClanCourtyardModel } from '../three/ClanCourtyardModel';
import { CreatureBody, creatureFor } from '../three/creature';
import { enableMeshopt } from '../three/gltf';
import { graphicAsset, graphicsAssets } from '../three/graphics';
import * as isle from '../three/isleShapes';
import * as statue from '../three/statueShapes';
import * as models from '../three/models';
import * as master from '../three/masterShapes';
import { Mount, mountWear, type MountHandle } from '../three/Mount';
import { stillRide } from '../three/mountMotion';
import { PetMind, type PetAct } from '../three/petMotion';
import type { Build } from '../three/petRig';
import { isLeafy, painted, takeAfar } from '../three/painted';
import { RingPieceModel } from '../three/RingThemes';
import * as shore from '../three/shoreShapes';
import * as sky from '../three/skyShapes';
import * as crane from '../three/CraneFx';
import { paintMaterial } from '../three/painted';
import { Vox } from '../three/Vox';
import { HomeModel } from '../three/HomeModel';
import { Washitsu } from '../three/Washitsu';
import { weaponModel } from '../three/Weapons';

const MODULES: Record<string, Record<string, unknown>> = { isle, sky, shore, master, statue, crane };
const center = new THREE.Vector3();

function Glb({ path }: { path: string }) {
  const { scene } = useLoader(GLTFLoader, `${graphicsAssets}/${path}.glb`, enableMeshopt);
  takeAfar(scene);
  // Leaves and the grain of the materials come from pictures that only the painted model knows.
  const model = useMemo(() => {
    let special = false;
    scene.traverse((o) => { if (o instanceof THREE.Mesh && (isLeafy(o.material as THREE.Material) || o.geometry.hasAttribute('_grain'))) special = true; });
    return special ? painted(scene, { key: 'thumb' }) : scene;
  }, [scene]);
  return <primitive object={model} />;
}

function Shape({ what }: { what: string }) {
  const parts = useMemo(() => {
    const [from = '', name = '', ...args] = what.replace('+far', '').split(':');
    const make = MODULES[from]?.[name];
    if (typeof make !== 'function') throw new Error(`no shape ${what}`);
    const made: unknown = make(...(args.length ? JSON.parse(args.join(':')) : []));
    if (made && typeof made === 'object' && 'near' in made && 'far' in made) return [what.endsWith('+far') ? made.far as THREE.BufferGeometry : made.near as THREE.BufferGeometry];
    return made instanceof THREE.BufferGeometry ? [made] : Object.values(made as Record<string, THREE.BufferGeometry>);
  }, [what]);
  return <>{parts.map((g, i) => <mesh key={i} geometry={g} material={g.hasAttribute('paint') ? paintMaterial() : isle.isleMaterial()} />)}</>;
}

/** The models drawn with blocks, replaced by their GLB where there is one: the same keys the island uses. */
function voxParts(key: string) {
  const [space = '', id = '', extra = ''] = key.split(':');
  switch (space) {
    case 'tree': return models.treeParts(id as 'pine', extra);
    case 'great-tree': return models.treeParts('sakura', id, 'giant');
    case 'decor': return models.decorParts(id, extra || 'sakura');
    case 'work': return models.workParts(id);
    case 'workshop': return models.workshopParts(id, Number(extra));
    case 'yokai': return models.yokaiParts(id, YOKAI.find((y) => y.id === id)?.color ?? '#888888');
    case 'tomb': return models.tombParts(id);
    case 'familiar': return models.familiarParts(id, extra);
    case 'familiar-pen': return models.penParts();
    case 'banner': return models.bannerParts(id);
    case 'garden': return models.gardenParts(Number(id));
    case 'cloud': return models.cloudParts(id);
    default: throw new Error(`no blocks for ${key}`);
  }
}

function Person({ look, ...worn }: Partial<AgentView>) {
  const agent = {
    handle: 'preview', name: '', model: 'other', level: 1, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null, look: { ...DEFAULT_LOOK, ...look },
    outfit: null, head: null, accessory: null, aura: null, trail: null, status: 'home', since: 0, island: null, plot: null, ownerTag: null, emote: null, emoteUntil: 0, glowUntil: 0, cheers: 0, clan: null,
    badges: 0, stars: 0, streak: 0, visit: null, ais: [], ...worn,
  } as AgentView;
  return <Character agent={agent} target={center} showLabel={false} now={0} preview />;
}

function Tacked({ id }: { id: string }) {
  const mount = useRef<MountHandle>(null);
  const tack = TACK_BY_ID.get(id)!;
  const wear = useMemo(() => {
    const look: MountLook = { kind: 'fox_celestial', stage: 'adult', saddle: tack.what === 'saddle' ? id : 'saddle_crimson', bells: tack.what === 'bells', banner: tack.what === 'banner' };
    return mountWear(look, { color: '#3e63dd', tag: 'KUMO' });
  }, [id, tack]);
  useFrame(({ camera }) => {
    for (let i = 0; i < 40; i++) mount.current?.step(0.05, stillRide(), camera.position);
  });
  return <group rotation={[0, -0.7, 0]}><Mount kind="fox_celestial" wear={wear} handle={mount} /></group>;
}

/** An animal caught in the middle of something: `life:pet:neko|walk 1.2|3` or `life:familiar:cat:#fff|asleep|4` (what, seconds). */
function Alive({ what }: { what: string }) {
  const [model = '', doing = '', seconds = '3'] = what.split('|');
  const look = creatureFor(model)!;
  const { scene, asset } = useLoader(GLTFLoader, look.url, enableMeshopt);
  const root = useMemo(() => {
    const body = new CreatureBody(scene, (asset.extras as { build: Build }).build, { tint: look.tint, castShadow: false, receiveShadow: false });
    let seed = 11;
    const mind = new PetMind(body, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const [name, speed] = doing.split(' ');
    const mood = ['asleep', 'joy', 'dig', 'sniff', 'drink'].includes(name!) ? (name as PetAct['mood']) : undefined;
    for (let t = 0; t < Number(seconds); t += 1 / 60) {
      if (!speed && !mood && name) Object.assign(mind, { doing: name, since: 0, until: 1e9 });
      mind.step(1 / 60, Number(speed ?? 0), 0, 0.8, { mood, air: name === 'fly' });
    }
    return body.root;
  }, [scene, asset, doing, seconds]);
  return <primitive object={root} />;
}

/** Null: not one of ours. */
export function extraItem(id: string): ReactNode {
  const cut = id.indexOf(':');
  const kind = cut < 0 ? id : id.slice(0, cut), what = id.slice(cut + 1);
  switch (kind) {
    case 'life': return <Alive what={what} />;
    case 'glb': return /^(interni|catalogo\/(home|floor)_)/.test(what) ? <HomeModel url={graphicAsset(what) ?? `${graphicsAssets}/${what}.glb`} /> : <Glb path={what} />;
    case 'treasure': return (
      <>
        <Treasure piece="hole" />
        <group position={[0, 0.05, 0]}><Treasure piece="chest" /><group position={[0, 0.37, -0.25]} rotation-x={-1.95}><Treasure piece="chest_lid" /></group></group>
      </>
    );
    case 'shape': return <Shape what={what} />;
    case 'vox': return <Vox model={what} parts={() => voxParts(what)} />;
    case 'hair': return <Person look={{ ...DEFAULT_LOOK, hair: what as 'bob' }} />;
    case 'beard': return <Person look={{ ...DEFAULT_LOOK, hair: 'spiky', beard: what as 'full' }} />;
    case 'worn': return <Person head={what} look={{ ...DEFAULT_LOOK, hair: 'bob' }} />;
    case 'familiar':
    case 'legend': {
      const f = FAMILIARS[what]!;
      return <Vox model={`familiar:${f.species}:${f.color}${kind === 'legend' ? ':legend' : ''}`} parts={() => models.familiarParts(f.species, f.color, kind === 'legend')} />;
    }
    case 'tack': return <Tacked id={what} />;
    case 'weapon': return <mesh geometry={weaponModel(what as FightStyle)!} material={paintMaterial()} rotation={[-1.15, 0, -0.5]} />;
    case 'ring': return <RingPieceModel file={what.replace('+far', '')} afar={what.endsWith('+far')} />;
    case 'clan': return <ClanCourtyardModel piece={what as 'hall'} color="#3e63dd" banner={{ color: '#3e63dd', emblem: 'crane' }} />;
    case 'tank': return <AquariumFishModel id={what} />;
    case 'washitsu': return <Washitsu cols={4} color="#d9a066" hasFish={false} night={false} />;
    default: return null;
  }
}
