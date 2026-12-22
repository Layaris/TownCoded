import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HEROES, RULES, abyssLand, startOfFloor } from '@towncoded/shared';
import { onPit, type Descent } from './abyss';
import { acts, legs, onFight, press, pump, seats, shake, sayWord as tell } from './fights';
import { enterHome, leaveHome } from './indoors';
import { myPace } from './skills';
import { listen, walkers } from './walkers';
import { SLICE, advance, shove, startSlide, turn, type Body, type Solid, type Steering } from './walkGround';
import { play } from '../sfx';
import { setPace } from '../sound';
import { useReducedMotion } from './useReducedMotion';

/** Steering and view down in the pagoda: the same body and the same blows as in the duels, on boards that fall. */

const wish = { x: 0, z: 0 };
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), away = new THREE.Vector3();
/** Tiles from which the view turns by itself to keep the nearest foe ahead. */
const WATCH = 10;
/** How long the thread of the spider lets one go. */
const TETHER = 5.5;

export function PitRig({ p, handle, steering, still }: { p: Descent; handle: string; steering: MutableRefObject<Steering>; still: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const calm = useReducedMotion();
  const body = useRef<Body | null>(null);
  const now = useRef(p);
  now.current = p;
  const led = useRef<{ fx: number; fz: number; x: number; z: number; at: number; ms: number } | null>(null);
  const view = useRef({ floor: -1, low: 0, far: 9.5, fallen: 0, from: new THREE.Vector3() });
  const ground = useRef({ key: '', land: (_x: number, _z: number) => true as boolean, posts: [] as Solid[] });

  useEffect(() => {
    const at = startOfFloor(now.current.plan, now.current.me);
    const b: Body = { ...at, y: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0 };
    body.current = b;
    enterHome(handle, '~pit', b, true);
    const s = steering.current, before = { yaw: s.yaw, pitch: s.pitch, distance: s.distance };
    Object.assign(s, { distance: 9.5, pitch: 0.5, cloud: false, run: null, sit: null, lead: null });
    return () => {
      leaveHome(handle);
      Object.assign(s, before);
      setPace('still', true);
    };
  }, [handle, steering]);

  useEffect(() => onFight(({ pit, me, e }) => {
    const b = body.current, d = now.current;
    if (!b || !pit || me == null) return;
    const mine = 'who' in e && e.who === me;
    if (e.k === 'warp' && mine) Object.assign(b, { x: e.x, z: e.z, y: 0, vx: 0, vz: 0, vy: 0, grounded: true });
    if (e.k === 'leap' && mine) {
      led.current = e.ms ? { fx: b.x, fz: b.z, x: e.x, z: e.z, at: performance.now(), ms: e.ms } : null;
      if (!e.ms) Object.assign(b, { x: e.x, z: e.z });
      Object.assign(b, { y: 0, vx: 0, vz: 0, vy: 0, grounded: true, slide: 0, hurt: 0 });
    }
    if (e.k === 'hit' && mine && (e.push[0] || e.push[1])) {
      shove(b, e.push, e.stun / 1000);
      b.yaw = Math.atan2(-e.push[0], -e.push[1]);
    }
    // The blow turns towards the nearest foe, with a small step into it.
    if (e.k === 'move' && mine && b.grounded && (e.m === 'fast' || (e.m === 'strike' && e.n) || e.m === 'bolt' || e.m === 'blast' || e.m === 'special')) {
      const near = nearest(d, b, e.m === 'fast' || e.m === 'strike' ? 4.2 : 14);
      if (!near) return;
      b.yaw = Math.atan2(near.x - b.x, near.z - b.z);
      const far = near.far - near.r;
      const dash = e.m !== 'fast' && e.m !== 'strike' ? 0 : e.rush ? Math.min(30, Math.max(0, far - 0.8) * 15) : far > 0.9 ? (e.m === 'fast' ? 5.5 : 9) : 0;
      b.vx += Math.sin(b.yaw) * dash;
      b.vz += Math.cos(b.yaw) * dash;
    }
  }), []);
  useEffect(() => onPit((e) => {
    if (e.k === 'phase') shake.power = Math.max(shake.power, 0.5);
  }), []);

  useFrame((_, dt) => {
    const b = body.current, s = steering.current, d = now.current, v = view.current, time = performance.now();
    if (!b) return;
    const fresh = v.floor !== d.v.floor;
    if (fresh) {
      v.floor = d.v.floor;
      Object.assign(b, startOfFloor(d.plan, d.me), { y: 0, vx: 0, vy: 0, vz: 0, grounded: true, slide: 0, hurt: 0 });
      s.yaw = d.plan.start.yaw + Math.PI;
      s.pitch = 0.5;
      v.fallen = 0;
      ground.current.posts = d.plan.posts.map((o) => ({ ...o }));
    }
    const key = [...d.gone.keys()].join() + d.v.floor;
    if (ground.current.key !== key) {
      ground.current.key = key;
      ground.current.land = abyssLand(d.plan, new Set(d.gone.keys()));
    }
    const me = d.v.who[d.me], up = me?.state === 'up', playing = d.v.phase === 'play';
    pump(b.grounded);
    const stop = still || s.held || !up || !playing;
    const push = stop ? 0 : Math.min(1, Math.hypot(s.x, s.y));
    const angle = Math.atan2(s.x, s.y);
    wish.x = -Math.sin(s.yaw - angle) * push;
    wish.z = -Math.cos(s.yaw - angle) * push;
    const lamp = d.lamp?.by === d.me, webbed = [...d.dangers.values()].some((z) => z.look === 'web' && time > z.lands && time < z.ends && z.shape.s === 'disc' && Math.hypot(z.shape.x - b.x, z.shape.z - b.z) < z.shape.r && b.y < 0.4);
    b.crouch = s.crouch;
    b.slow = legs() * RULES.fight.pace * myPace() * (me?.ofuda.includes('wind') ? 1.1 : 1) * (lamp ? 0.8 : 1) * (webbed ? 0.5 : 1);
    if (s.slide && !stop && !(b.hurt && b.hurt > 0) && startSlide(b, wish)) {
      if (lamp) tell('{"f":"dodge"}');
      else press('dodge');
      s.onSlide?.();
    }
    s.slide = s.toss = false;
    s.tap = null;
    const { land, posts } = ground.current;
    // Nobody walks through the big ones.
    const around = b.slide ? posts : [...posts, ...[...d.foes.values()].filter((f) => f.max > 100 && f.pose !== 'hide' && Math.abs(f.at.y - b.y) < 1).map((f): Solid => ({ x: f.at.x, z: f.at.z, r: 0.75, soft: true }))];
    let left = up || b.y < -0.05 ? Math.min(dt, 0.25) : 0;
    const lead = led.current;
    if (lead) {
      const k = Math.min(1, (time - lead.at) / lead.ms);
      Object.assign(b, { x: lead.fx + (lead.x - lead.fx) * k, z: lead.fz + (lead.z - lead.fz) * k, vx: 0, vz: 0 });
      if (k === 1) led.current = null;
      left = 0;
    }
    const gust = d.gust && time < d.gust.until ? d.gust : null, wet = time < d.wet;
    while (left > 0) {
      const slice = Math.min(left, SLICE);
      left -= slice;
      const [vx, vz] = [b.vx, b.vz];
      const event = advance(b, wish, s.jump && !stop, around, land, slice);
      if (event) s.jump = false;
      // On the water feet slip: only a part of what they ask is done.
      if (wet && b.grounded && !b.slide) {
        const hold = 0.86 ** (slice * 90);
        b.vx += (vx - b.vx) * hold * 0.92;
        b.vz += (vz - b.vz) * hold * 0.92;
      }
      if (gust && playing && up) {
        const k = gust.force * (b.crouch ? 0.35 : 1) * slice;
        b.x += gust.dx * k;
        b.z += gust.dz * k;
      }
      const t = d.thread;
      if (t && playing && (t.a === d.me || t.b === d.me)) {
        const o = t.b == null ? t : seats.get(d.v.who[t.a === d.me ? t.b : t.a]?.handle ?? '');
        const far = o ? Math.hypot(o.x - b.x, o.z - b.z) : 0;
        if (o && far > TETHER) {
          const k = Math.min(1, (far - TETHER) * 5 * slice) / far;
          b.x += (o.x - b.x) * k;
          b.z += (o.z - b.z) * k;
        }
      }
      if (event === 'jump') press('relax');
      if (event === 'lost') {
        Object.assign(b, { y: -15.9, vy: 0, grounded: false });
        if (!v.fallen) play('escape');
        v.fallen = time;
      }
    }
    s.jump = false;
    setPace(playing ? 'run' : 'still');
    const act = acts.get(handle), focus = up ? nearest(d, b, WATCH) : null;
    if (focus && push < 0.1 && act && act.m !== 'win' && act.m !== 'ko' && !b.slide && !(b.hurt && b.hurt > 0)) b.yaw = turn(b.yaw, Math.atan2(focus.x - b.x, focus.z - b.z), Math.min(1, dt * 18));

    // Whoever is out looks at a companion still standing.
    let seen: { x: number; y: number; z: number } = b;
    if (!up && me?.state !== 'down') {
      const other = d.v.who.findIndex((h, i) => i !== d.me && h.state === 'up');
      const w = other >= 0 ? walkers.get(d.v.who[other]!.handle) : null;
      if (w) seen = w;
      else if (b.y < -1) seen = { x: d.plan.start.x, y: 0, z: d.plan.start.z };
    }
    const quiet = time - s.looked > 1500;
    if (focus && quiet) {
      // Behind the spirit, a little aside, with the foe ahead.
      const back = Math.atan2(b.x - focus.x, b.z - focus.z), off = THREE.MathUtils.euclideanModulo(s.yaw - back + Math.PI, Math.PI * 2) - Math.PI;
      const free = 0.5;
      if (Math.abs(off) > free && focus.far > 1.4) s.yaw = turn(s.yaw, back + Math.sign(off) * free, 1 - Math.exp(-dt * 2.1));
    } else if (push > 0.1 && quiet) s.yaw = turn(s.yaw, b.yaw + Math.PI, Math.min(1, dt * 1.5 * Math.abs(Math.sin(angle))));
    // Wide rooms and big foes ask for more room.
    const giant = [...d.foes.values()].some((f) => f.max > 100);
    const want = s.distance * (giant ? 1.22 : 1) * THREE.MathUtils.clamp(1.1 / camera.aspect, 1, 1.4);
    v.far += (want - v.far) * (fresh ? 1 : 1 - Math.exp(-dt * 2.4));
    v.low += ((b.crouch || b.slide ? 0.28 : 0) - v.low) * Math.min(1, dt * 12);
    const pitch = Math.min(1.2, s.pitch + (giant ? 0.06 : 0)), flat = Math.cos(pitch) * v.far;
    away.set(seen.x, Math.max(-2, seen.y) * 0.6 + 1.15 - v.low, seen.z);
    aim.lerp(away, fresh || aim.distanceTo(away) > 14 ? 1 : 1 - Math.exp(-dt * (seen === b ? 26 : 5)));
    eye.set(aim.x + Math.sin(s.yaw) * flat, aim.y + Math.sin(pitch) * v.far, aim.z + Math.cos(s.yaw) * flat);
    camera.position.lerp(eye, calm || fresh ? 1 : 1 - Math.exp(-dt * 16));
    camera.lookAt(aim);
    listen(camera.quaternion);
    if (!calm && shake.power) {
      const t = time / 1000, k = shake.power * 0.42;
      camera.position.x += Math.sin(t * 71) * k;
      camera.position.y += Math.sin(t * 83 + 1) * k;
      camera.rotateZ(Math.sin(t * 67 + 2) * k * 0.05);
    }
  }, -1);
  return null;
}

/** The nearest foe within reach, as it is drawn. */
export function nearest(d: Descent, from: { x: number; z: number }, reach: number) {
  let best: { x: number; z: number; far: number; r: number; slot: number } | null = null;
  for (const f of d.foes.values()) {
    if (f.pose === 'hide' || f.slot < HEROES) continue;
    const far = Math.hypot(f.at.x - from.x, f.at.z - from.z), r = f.max > 100 ? 0.6 : 0;
    if (far - r < (best ? best.far - best.r : reach)) best = { x: f.at.x, z: f.at.z, far, r, slot: f.slot };
  }
  return best;
}
