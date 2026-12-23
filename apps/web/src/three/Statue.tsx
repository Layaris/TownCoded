import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { STATUE, type AgentView, type StatueView } from '@towncoded/shared';
import { monthName, useLang } from '../i18n';
import { HAT_LIFT } from './Character';
import { SoftGraphic } from './GraphicAppear';
import { crownModel, isleMaterial } from './isleShapes';
import { mapMarks } from './mapMarks';
import { characterArm, characterBody, characterLeg } from './models';
import { useStone } from './spiritStone';
import { PLINTH, cushionModel, plinthModel } from './statueShapes';
import { onStage } from './onStage';
import { useReducedMotion } from './useReducedMotion';
import { V, toonMaterial, voxGeometry, type Part } from './voxel';
import { walkers } from './walkers';
import { myFight } from './fights';
import { myGame } from './playground';

/** The name shows to who walks this near. */
const NEAR = 3.6;
const none = () => null;

/** A spirit with only what is carved of it. */
const model = (c: NonNullable<StatueView['champion']>): AgentView => ({
  handle: `statue:${c.month}`, name: c.name, level: 1, model: 'other', tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null,
  look: c.look, outfit: c.outfit, head: c.head, accessory: null, status: 'home', since: 0, island: null, plot: null, ownerTag: null, emote: null, emoteUntil: 0,
  glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [],
});

function Carved({ agent, shadow }: { agent: AgentView; shadow: boolean }) {
  const stone = useStone(agent);
  return <mesh name="Champion in stone" geometry={stone} material={isleMaterial()} castShadow={shadow} receiveShadow dispose={null} raycast={none} />;
}

const grey = new THREE.Color();
const carve = (parts: readonly Part[]): Part[] => parts.map((p) => {
  const { r, g, b } = grey.set(p[6]);
  const v = 0.36 + 0.3 * (0.2126 * r + 0.7152 * g + 0.0722 * b);
  return [p[0], p[1], p[2], p[3], p[4], p[5], `#${grey.setRGB(v, v, v * 0.97).getHexString()}`];
});
/** The same statue in cubes, for the plain graphics and for a model that does not load. */
function Cubes({ agent }: { agent: AgentView }) {
  const key = `statue:${JSON.stringify([agent.look, agent.outfit, agent.head])}`;
  const [body, arm, leg] = useMemo(() => [
    voxGeometry(`${key}:body`, () => carve(characterBody(agent.look, agent.outfit, agent.head))),
    voxGeometry(`${key}:arm`, () => carve(characterArm(agent.outfit, agent.look.skin))),
    voxGeometry(`${key}:leg`, () => carve(characterLeg(agent.outfit))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [key]);
  const m = toonMaterial();
  return (
    <group>
      <mesh geometry={body} material={m} castShadow dispose={null} raycast={none} />
      {[-1, 1].map((s) => <mesh key={s} geometry={leg} material={m} position={[s * 1.2 * V, 3 * V, 0]} dispose={null} raycast={none} />)}
      <mesh geometry={arm} material={m} position={[-3.3 * V, 7 * V, 0]} rotation-z={-0.4} dispose={null} raycast={none} />
      <mesh geometry={arm} material={m} position={[3.3 * V, 7 * V, 0]} rotation-z={2.6} dispose={null} raycast={none} />
    </group>
  );
}

/** Who won the games of last month, in stone. Before the first champion the crown waits on a cushion. */
export function Statue({ view, walking, lite }: { view: StatueView; walking: boolean; lite: boolean }) {
  const { t, lang } = useLang();
  const { champion, lead } = view;
  const agent = useMemo(() => (champion ? model(champion) : null), [JSON.stringify(champion)]);
  const crown = useRef<THREE.Mesh>(null);
  const group = useRef<THREE.Group>(null);
  const [near, setNear] = useState(false);
  /** Stone is as heavy as a spirit: from far away the cubes are enough, like for the others. */
  const [fine, setFine] = useState(false);
  const still = useReducedMotion();
  useEffect(() => {
    mapMarks.set('statue', { x: STATUE.x, z: STATUE.z, icon: '🏆' });
    return () => void mapMarks.delete('statue');
  }, []);
  // On the head of the statue, over its hat; on the cushion when there is nobody.
  const top = champion ? PLINTH + 1.93 + (HAT_LIFT[champion.head ?? ''] ?? 0) : PLINTH + 0.24;
  useFrame((frame) => {
    let here = false;
    for (const w of walkers.values()) if (w.local && Math.hypot(w.x - STATUE.x, w.z - STATUE.z) < NEAR) here = true;
    // Its words would cover a game or a duel fought beside it.
    if (here && (myGame() || myFight())) here = false;
    if (here !== near) setNear(here);
    const far = Math.hypot(frame.camera.position.x - STATUE.x, frame.camera.position.y, frame.camera.position.z - STATUE.z);
    if (fine ? far > (lite ? 15 : 24) : far < (lite ? 12 : 20)) setFine(!fine);
    if (!crown.current || !group.current || !onStage(frame, group.current, 3) || still) return;
    const time = performance.now() / 1000;
    crown.current.rotation.y = time * 0.5;
    crown.current.position.y = top + Math.sin(time * 1.6) * 0.03;
  });
  const w = t.isle.statue;
  return (
    <group ref={group} name="Statue of the champion" position={[STATUE.x, 0, STATUE.z]} rotation-y={STATUE.ry}>
      <mesh geometry={plinthModel()} material={isleMaterial()} castShadow={!lite} receiveShadow dispose={null} raycast={none} />
      {agent ? (
        <group position-y={PLINTH}>
          {fine ? <SoftGraphic key={agent.handle + agent.name} fallback={<Cubes agent={agent} />}><Carved agent={agent} shadow={!lite} /></SoftGraphic> : <Cubes agent={agent} />}
        </group>
      ) : <mesh geometry={cushionModel()} material={isleMaterial()} dispose={null} raycast={none} />}
      <mesh ref={crown} position-y={top} geometry={crownModel()} material={isleMaterial()} scale={champion ? 1.05 : 1.25} dispose={null} raycast={none} />
      {walking && near && (
        <Html position={[0, 0.1, 1.05]} center zIndexRange={[24, 20]} style={{ pointerEvents: 'none' }}>
          <div className="label3d statue-label">
            <b>🏆 {champion ? w.of(champion.name, monthName(champion.month, lang)) : w.waiting}</b>
            <span>{lead ? w.lead(lead.name, lead.points) : w.open}</span>
          </div>
        </Html>
      )}
    </group>
  );
}
