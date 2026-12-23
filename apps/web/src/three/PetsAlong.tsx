import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RULES, type PlotView, type WorldSnapshot } from '@towncoded/shared';
import { nextCall, petVoice } from '../petVoice';
import { ContactShadow } from './ContactShadow';
import { PetCharmMesh, PetCoat, YoungPet } from './PetDetails';
import { Vox } from './Vox';
import { sign } from './TogetherFx';
import { carriedBy, carrierOf } from './together';
import { petParts } from './models';
import type { PetAct } from './petMotion';
import { inGame } from './playground';
import { onShore, onShoreNews } from './shore';
import { touch } from './solids';
import { landUnder, solidsOf, turn, type Solid } from './walkGround';
import { hearing, useWalkers, walkers } from './walkers';

const FLIES = new Set(['baby_dragon', 'ltd_lucky_crane', 'ltd_uguisu']);
/** Tiles kept from its human (the familiars stay nearer), and beyond which it gives up running and appears beside. */
const HEEL = 1.5, LOST = 13;

/** The pets that follow their humans on foot. On phones only the one of who is walking here. */
export function PetsAlong({ world, lightweight, me }: { world: WorldSnapshot; lightweight: boolean; me?: string }) {
  useWalkers();
  const solids = useMemo(() => solidsOf(world), [world]);
  const land = useMemo(() => landUnder(world), [world.island.id, world.island.rings]);
  return (
    <>
      {world.plots.map((p) => {
        const who = p.along && world.agents.find((a) => a.ownerTag === p.ownerTag && walkers.has(a.handle));
        if (!who || (lightweight && who.handle !== me)) return null;
        return <Along key={`${who.handle}:${p.along!.item}`} handle={who.handle} mine={who.handle === me} along={p.along!} solids={solids} land={land} light={lightweight} />;
      })}
    </>
  );
}

function Along({ handle, mine, along, solids, land, light }: { handle: string; mine: boolean; along: NonNullable<PlotView['along']>; solids: Solid[]; land: (x: number, z: number) => boolean; light: boolean }) {
  /** What it is doing: petMotion.ts turns it into paws, tail and nose. */
  const act = useRef<PetAct>({});
  const group = useRef<THREE.Group>(null);
  const call = useRef<THREE.Sprite>(null);
  const id = along.item;
  const flies = FLIES.has(id);
  const hops = id.includes('rabbit');
  const young = RULES.petYoungDays, adult = RULES.petAdultDays;
  const growth = 0.6 + 0.2 * Math.min(1, along.age / young) + 0.2 * THREE.MathUtils.clamp((along.age - young) / (adult - young), 0, 1);
  const body = useRef<{ x: number; z: number; yaw: number; speed: number; side: number; up: number } | null>(null);
  /** Something under the ground: which way, how near, until when. */
  const scent = useRef<{ yaw: number; near: boolean; at: number } | null>(null);
  /** Helping with the spade. */
  const digs = useRef<{ x: number; z: number; at: number; joy: boolean } | null>(null);
  const seconds = () => performance.now() / 1000;
  useEffect(() => {
    const heard = onShoreNews((m) => {
      if (!mine || m.type !== 'sniff') return;
      if (!scent.current || scent.current.near !== m.near) petVoice(id, 0.8);
      scent.current = { yaw: m.yaw, near: m.near, at: seconds() };
    });
    const saw = onShore((m) => {
      if (m.type !== 'dig' || m.handle !== handle) return;
      digs.current = { x: m.at[0], z: m.at[1], at: seconds(), joy: !!m.chest };
      if (m.chest) scent.current = null;
      if (m.chest) setTimeout(() => petVoice(id, hearing(m.at[0], m.at[1])), 2100);
    });
    return () => {
      heard();
      saw();
    };
  }, [handle, mine, id]);
  const talk = useRef(performance.now() / 1000 + 2);
  useFrame((_, dt) => {
    const w = walkers.get(handle);
    const g = group.current;
    if (!g) return;
    // Not in the way of the games (beside a false lantern it would say who is hidden there), nor of who is up on somebody's shoulders.
    g.visible = !!w && !inGame(handle) && !carrierOf(handle);
    if (!w) return;
    const now = seconds();
    const b = (body.current ??= { x: w.x - Math.sin(w.yaw) * HEEL, z: w.z - Math.cos(w.yaw) * HEEL, yaw: w.yaw, speed: 0, side: 1, up: flies ? 0.85 : 0 });
    const smell = scent.current && now - scent.current.at < 3.4 ? scent.current : null;
    const hole = digs.current && now - digs.current.at < 3.2 ? digs.current : null;
    // Where it wants to be: at the hole, on the trail a few steps ahead, or behind its human on the side where it already is.
    let gx: number, gz: number, stop = 0.12;
    if (hole) {
      const a = w.yaw + b.side * 0.9;
      [gx, gz] = [w.x + Math.sin(a) * 1.05, w.z + Math.cos(a) * 1.05];
    } else if (smell) {
      const far = smell.near ? 0.95 : 1.9;
      [gx, gz] = [w.x + Math.sin(smell.yaw) * far, w.z + Math.cos(smell.yaw) * far];
    } else {
      const away = Math.hypot(b.x - w.x, b.z - w.z);
      b.side = Math.sign((b.x - w.x) * Math.cos(w.yaw) - (b.z - w.z) * Math.sin(w.yaw)) || b.side;
      const a = w.yaw + Math.PI - b.side * 0.75;
      [gx, gz] = [w.x + Math.sin(a) * HEEL, w.z + Math.cos(a) * HEEL];
      // Close enough and nobody is going anywhere: it stays where it is.
      if (away < HEEL + 0.55 && away > 0.6) stop = 0.8;
    }
    const dx = gx - b.x, dz = gz - b.z;
    const d = Math.hypot(dx, dz);
    if (d > LOST || (d > 3 && b.speed < 0.2 && Math.hypot(w.x - b.x, w.z - b.z) > 5.5 && land(gx, gz))) Object.assign(b, { x: gx, z: gz, speed: 0 });
    const want = d > stop ? Math.min(RULES.stroll.speed * 1.75, 1.2 + d * 3.1) : 0;
    b.speed += (want - b.speed) * Math.min(1, dt * 9);
    let went = 0;
    if (d > 0.02 && b.speed > 0.15) {
      const step = Math.min(d, b.speed * Math.min(dt, 0.1));
      let x = b.x + (dx / d) * step, z = b.z + (dz / d) * step;
      if (!flies)
        for (const s of solids) {
          const wall = touch(s, x, z, 0.24);
          if (wall) [x, z] = [x + wall.x * wall.deep, z + wall.z * wall.deep];
        }
      // On the ground it stops at the brink and waits.
      if (flies || land(x, z)) {
        went = Math.hypot(x - b.x, z - b.z) / Math.max(dt, 0.001);
        [b.x, b.z] = [x, z];
      } else b.speed = 0;
    }
    const moving = went > 0.35;
    if (now > talk.current) {
      talk.current = now + nextCall();
      petVoice(id, hearing(b.x, b.z) * 0.75);
    }
    const facing = hole ? Math.atan2(hole.x + Math.sin(w.yaw) * 0.7 - b.x, hole.z + Math.cos(w.yaw) * 0.7 - b.z) : moving ? Math.atan2(dx, dz) : smell ? smell.yaw : Math.atan2(w.x - b.x, w.z - b.z);
    b.yaw = turn(b.yaw, facing, Math.min(1, dt * (moving ? 14 : 5)));
    const scratching = (hole && now - hole.at < 1.5) || (smell?.near && !moving);
    const joy = hole?.joy && now - hole.at > 1.7;
    // Digging it comes down to the ground, whatever wings it has.
    const down = !!hole || !!smell?.near;
    b.up += ((flies && !down ? 0.85 : 0) - b.up) * Math.min(1, dt * 4);
    g.position.set(b.x, b.up, b.z);
    g.rotation.y = b.yaw;
    const a = act.current;
    a.air = b.up > 0.12;
    a.mood = joy ? 'joy' : hole && scratching ? 'dig' : smell ? 'sniff' : null;
    a.look = { yaw: Math.atan2(w.x - b.x, w.z - b.z), up: 0.7 };
    if (call.current) {
      call.current.visible = !!smell && !hole;
      call.current.scale.setScalar((smell?.near ? 0.72 : 0.58) * (1 + Math.sin(now * (smell?.near ? 14 : 5)) * 0.1));
      call.current.material = smell?.near ? shout() : nose();
    }
  });
  if (carriedBy(handle) && light) return null;
  return (
    <group ref={group} name={`along:${handle}`}>
      <PetCoat.Provider value={(along.pet.bond ?? 0) >= RULES.petCharms[3] ? 2 : (along.pet.bond ?? 0) >= RULES.petCharms[2] ? 1 : 0}>
        <YoungPet.Provider value={1 - Math.min(1, along.age / adult)}>
          <Vox model={`pet:${id}`} parts={() => petParts(id)} act={act} scale={growth} castShadow={!light} />
        </YoungPet.Provider>
      </PetCoat.Provider>
      {light && !flies && <ContactShadow width={0.8 * growth} depth={1.05 * growth} />}
      {along.pet.charm !== 'none' && <PetCharmMesh charm={along.pet.charm} height={growth * (hops ? 1.16 : 0.92) + 0.15} />}
      <sprite ref={call} position={[0, growth * 1.25 + 0.2, 0]} visible={false} raycast={() => null} />
    </group>
  );
}

/** What it says while it smells: something this way, then: here! Shared by all the pets. */
const said = new Map<string, THREE.SpriteMaterial>();
const mark = (text: string, color: string) => {
  let m = said.get(text);
  if (!m) said.set(text, (m = new THREE.SpriteMaterial({ map: sign(text), color, transparent: true, depthTest: false, toneMapped: false })));
  return m;
};
const nose = () => mark('?', '#ffe9b0');
const shout = () => mark('!', '#ff9a4a');
