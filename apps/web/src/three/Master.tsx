import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { DEFAULT_LOOK, DOJO, isMaster, type AgentView } from '@towncoded/shared';
import { useLang } from '../i18n';
import { Character } from './Character';
import { fightOf, useFights } from './fights';
import { isleMaterial } from './isleShapes';
import { mapMarks } from './mapMarks';
import { dojoModel } from './masterShapes';
import { useWalkers } from './walkers';

/** The tengu is drawn by the same code as every spirit, so he has all the moves: only his face and wings are his own. */
const tengu = (handle: string, name: string, level: number): AgentView => ({
  handle, name, level: 5, model: 'other', tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null,
  look: { ...DEFAULT_LOOK, hair: 'bald', skin: '#e2402f' } as AgentView['look'],
  outfit: 'hakama', head: 'master_tengu', accessory: null, status: 'home', since: level, island: null, plot: null, ownerTag: null, emote: null, emoteUntil: 0,
  glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [],
});
const HOME = new THREE.Vector3(DOJO.x, 0, DOJO.z);
const CENTRE = new THREE.Vector3();

/** The mat, the master waiting on it, and the masters fighting right now, one for each practice duel. */
export function Master({ now, walking, contactShadow }: { now: number; walking: boolean; contactShadow: boolean }) {
  const { t } = useLang();
  const name = t.fight.practice.name;
  const busy = useWalkers().split(',').filter(isMaster);
  useFights();
  const resident = useMemo(() => tengu('~tengu', name, 0), [name]);
  const away = busy.length > 0;
  useEffect(() => {
    if (away) return;
    mapMarks.set('master', { x: DOJO.x, z: DOJO.z, icon: '👺' });
    return () => void mapMarks.delete('master');
  }, [away]);
  return (
    <>
      <mesh name="Dojo" position={[DOJO.x, 0, DOJO.z]} rotation-y={DOJO.ry} geometry={dojoModel()} material={isleMaterial()} castShadow receiveShadow dispose={null} raycast={() => null} />
      {!away && <Character agent={resident} target={HOME} lookAt={CENTRE} color="#e2402f" now={now} contactShadow={contactShadow} compactLabel labelOnHover={!walking} />}
      {busy.map((handle) => <Fighting key={handle} handle={handle} name={name} aura={fightOf(handle)?.f.who[1].aura ?? null} now={now} contactShadow={contactShadow} />)}
    </>
  );
}

function Fighting({ handle, name, aura, now, contactShadow }: { handle: string; name: string; aura: string | null; now: number; contactShadow: boolean }) {
  const agent = useMemo(() => ({ ...tengu(handle, name, 1), aura }), [handle, name, aura]);
  return <Character agent={agent} target={HOME} color="#e2402f" now={now} contactShadow={contactShadow} compactLabel />;
}
