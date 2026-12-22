import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { DEFAULT_LOOK, DOJO, HAIR_COLORS, SKIN_TONES, isMaster, masterClass, type AgentView, type FightClass } from '@towncoded/shared';
import { useLang } from '../i18n';
import { Character } from './Character';
import { fightOf, useFights } from './fights';
import { mapMarks } from './mapMarks';
import { dojoModel } from './masterShapes';
import { paintMaterial } from './painted';
import { useWalkers } from './walkers';

/** The tengu is drawn by the same code as every spirit, so he has all the moves: only his face and wings are his own. */
const tengu = (handle: string, name: string, level: number): AgentView => ({
  handle, name, level: 5, model: 'other', tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null,
  look: { ...DEFAULT_LOOK, hair: 'bald', skin: '#e2402f' } as AgentView['look'],
  outfit: 'hakama', head: 'master_tengu', accessory: null, status: 'home', since: level, island: null, plot: null, ownerTag: null, emote: null, emoteUntil: 0,
  glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [],
});
/** The five masters: hair, clothes and hat of their class. */
const FIVE: Record<FightClass, { look: Partial<AgentView['look']>; outfit: string; dye: string; head: string | null; color: string }> = {
  samurai: { look: { hair: 'bun', hairColor: HAIR_COLORS[0], beard: 'goatee' }, outfit: 'haori', dye: 'ai', head: 'isle_kabuto', color: '#3f74d6' },
  miko: { look: { hair: 'long', hairColor: HAIR_COLORS[0], skin: SKIN_TONES[0] }, outfit: 'kimono', dye: 'beni', head: null, color: '#ff8fb8' },
  oni: { look: { hair: 'messy', hairColor: HAIR_COLORS[3], skin: '#d8452f' as never, eyes: '#f2a900' }, outfit: 'happi', dye: 'sumi', head: 'oni_horns', color: '#f0202c' },
  onmyoji: { look: { hair: 'long', hairColor: HAIR_COLORS[3], eyes: '#7b2cbf' }, outfit: 'starlight_robe', dye: 'shiro', head: 'kasa', color: '#1f9be8' },
  ninja: { look: { hair: 'spiky', hairColor: HAIR_COLORS[0], eyes: '#c2185b' }, outfit: 'yukata', dye: 'sumi', head: 'kitsune_mask', color: '#8a5bff' },
};
const five = (handle: string, name: string, cls: FightClass): AgentView => {
  const { look, outfit, dye, head } = FIVE[cls];
  return { ...tengu(handle, name, 1), look: { ...DEFAULT_LOOK, ...look }, outfit, dye, head };
};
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
      <mesh name="Dojo" position={[DOJO.x, 0, DOJO.z]} rotation-y={DOJO.ry} geometry={dojoModel()} material={paintMaterial()} castShadow receiveShadow dispose={null} raycast={() => null} />
      {!away && <Character agent={resident} target={HOME} lookAt={CENTRE} color="#e2402f" now={now} contactShadow={contactShadow} compactLabel labelOnHover={!walking} />}
      {busy.map((handle) => <Fighting key={handle} handle={handle} name={fightOf(handle)?.f.who[1].name ?? name} aura={fightOf(handle)?.f.who[1].aura ?? null} now={now} contactShadow={contactShadow} />)}
    </>
  );
}

function Fighting({ handle, name, aura, now, contactShadow }: { handle: string; name: string; aura: string | null; now: number; contactShadow: boolean }) {
  const cls = masterClass(handle);
  const agent = useMemo(() => ({ ...(cls ? five(handle, name, cls) : tengu(handle, name, 1)), aura }), [handle, name, aura, cls]);
  return <Character agent={agent} target={HOME} color={cls ? FIVE[cls].color : '#e2402f'} now={now} contactShadow={contactShadow} compactLabel />;
}
