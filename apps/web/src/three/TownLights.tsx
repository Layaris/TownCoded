import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ABYSS_GATE, type Weather, type WorldSnapshot } from '@towncoded/shared';
import type { Resident } from './Island';
import { DECOR_SPOTS } from './models';
import { LANTERN_POSTS, RINGS, WORK_PLACES, islandReach, plotToWorld, polar, ringSpot } from './layout';
import { leafClock } from './leafAtlas';
import { skyLight } from './skyLight';
import { blankLamps, lampPicture, town, type Lamp } from './townLight';
import { hasAbyss } from './walkGround';
import { useReducedMotion } from './useReducedMotion';

const LIT_DECOR: Record<string, Partial<Lamp>> = {
  stone_lantern: { r: 2.3, power: .75 }, paired_lantern: { r: 2.4, power: .8 }, golden_lantern: { r: 3, power: .9 },
  arcade_cabinet: { r: 2, power: .6, color: '#6fc4e8' }, spirit_fox_statue: { r: 2.4, power: .55, color: '#9ed6f0' },
};
const LIT_WORKS: Record<string, number> = { shrine: 4.2, ramen_alley: 5, onsen: 4.4, arcade_hall: 4.6, sky_pagoda: 5, notice_board: 2.4 };

/** Everything that shines at night, seen from above. */
export function lampsOf(world: WorldSnapshot, residents: Map<string, Resident>, deepNight: boolean): Lamp[] {
  const { island } = world;
  const lamps: Lamp[] = Array.from({ length: 6 }, (_, i) => ({ ...polar(i * 60, 5.5), r: 3.4, power: .6 }));
  if (island.completed.includes('paper_lanterns')) for (const at of LANTERN_POSTS) lamps.push({ x: at.x, z: at.z, r: 3.2, power: .7 });
  if (hasAbyss(world)) lamps.push({ x: ABYSS_GATE.x, z: ABYSS_GATE.z, r: 4.2, power: .8, color: '#8f7bff' });
  if (island.fair) lamps.push({ x: 0, z: 6.4, r: 3.6, power: .8 });
  for (const [id, r] of Object.entries(LIT_WORKS)) {
    if (island.completed.includes(id)) lamps.push({ x: WORK_PLACES[id]!.x, z: WORK_PLACES[id]!.z, r, power: .8, ...(id === 'arcade_hall' ? { power: 1, color: '#ff9adb' } : {}) });
  }
  if (island.rings) for (const spot of RINGS[0].buildings) lamps.push({ ...ringSpot(0, spot), r: 4.6, power: .8 });
  for (const plot of world.plots) {
    const awake = residents.get(plot.ownerTag)?.working || !deepNight;
    if (plot.home > 0) {
      // A townhouse always keeps a lantern by the door; the windows only shine for who is awake.
      const door = plotToWorld(plot.slot, 0, .35);
      lamps.push({ x: door.x, z: door.z, r: awake ? 3.6 : 2.4, power: awake ? .85 : plot.home >= 3 ? .5 : .28 });
    }
    for (const item of plot.decor) {
      const lit = LIT_DECOR[item.item], spot = DECOR_SPOTS[item.spot];
      if (!lit || !spot) continue;
      const at = plotToWorld(plot.slot, spot[0], spot[1]);
      lamps.push({ x: at.x, z: at.z, r: 2.2, power: .7, ...lit });
    }
  }
  return lamps;
}

/** Turns on the light of the town (townLight.ts) while this island is drawn, and only then. */
export function TownLights({ world, night, hour, weather, working }: {
  world: WorldSnapshot; night: number; hour: number; weather: Weather | null; working: Map<string, Resident>;
}) {
  const scene = useThree((s) => s.scene);
  const still = useReducedMotion();
  const reach = islandReach(world.island.rings ?? 0) + 1;
  const deepNight = night >= .85;
  const list = JSON.stringify(night > .1 ? lampsOf(world, working, deepNight) : []);
  const picture = useMemo(() => list === '[]' ? null : lampPicture(JSON.parse(list) as Lamp[], reach), [list, reach]);
  useEffect(() => () => picture?.dispose(), [picture]);
  const kind = weather?.kind;
  const look = useMemo(() => {
    const light = skyLight(hour, kind && { kind });
    return {
      dusk: THREE.MathUtils.smoothstep(night, .12, .8) * 2.6,
      wet: kind === 'rain' ? .8 : kind === 'storm' ? 1 : 0,
      clouds: (1 - night) * (1 - light.cover) * .34,
      zenith: light.zenith, horizon: light.horizon, below: light.below,
      sunAt: light.keyAt.clone().normalize(),
      sunAir: light.key.clone().lerp(light.horizon, .45).convertLinearToSRGB(),
      haze: (1 - night) * (1 - light.cover) * (.25 + .75 * (1 - THREE.MathUtils.smoothstep(light.keyAt.y / light.keyAt.length(), .3, .8))),
      rim: light.high.clone().lerp(light.key, .35).multiplyScalar(.42 + night * .1),
    };
  }, [hour, kind, night]);
  const drift = useMemo(() => new THREE.Vector2(), []);
  useFrame((_, dt) => {
    // With "reduce motion" the rings of the rain open slowly, like the rain itself.
    town.townTime.value = (town.townTime.value + Math.min(dt, .1) * (still ? .3 : 1)) % 900;
    if (still) return;
    drift.x = (drift.x + Math.min(dt, .1) * .0032) % 1;
    leafClock.value += Math.min(dt, .1);
  });
  useEffect(() => {
    const before = scene.onBeforeRender, after = scene.onAfterRender;
    scene.onBeforeRender = () => {
      town.townOn.value = 1;
      town.townLamps.value = picture ?? blankLamps;
      town.townReach.value = reach;
      town.townDusk.value = picture ? look.dusk : 0;
      town.townDrift.value.copy(drift);
      town.townClouds.value = look.clouds;
      town.townWet.value = look.wet;
      town.townRim.value.copy(look.rim);
      town.townSunAt.value.copy(look.sunAt);
      town.townSunAir.value.copy(look.sunAir);
      town.townHaze.value = look.haze;
      town.townZenith.value.copy(look.zenith);
      town.townHorizon.value.copy(look.horizon);
      town.townBelow.value.copy(look.below).multiplyScalar(.42);
    };
    scene.onAfterRender = () => { town.townOn.value = 0; };
    return () => { scene.onBeforeRender = before; scene.onAfterRender = after; };
  }, [scene, picture, reach, look, drift]);
  return null;
}
