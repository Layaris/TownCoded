import { onStage } from './onStage';
import type { PetAct } from './petMotion';
import { turn } from './walkGround';
import { useReducedMotion } from './useReducedMotion';
import { Ceremony } from './Celebrations';
import { HomeSpirits } from './PetDetails';
import type { Delivery } from './WorldScene';
import { aiNames, workingAiText } from '../modelName';
import { memo, useContext, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { Html } from './Html';
import * as THREE from 'three';
import { useSpeech } from './speech';
import { Charm, Cloud, Gadget, Shoe } from './StrollGear';
import { footfall } from '../sfx';
import { mountSound } from '../mountSfx';
import { inSnow, flakes, leavePrint, pawPrint, trailOf } from './Prints';
import { underfoot } from './sky';
import { onPath } from './layout';
import { HOVER, aside, hearing, useOnFoot, walkers, type Walk } from './walkers';
import { hasLeapt, useVeiled } from './skills';
import { acts, clock as fightClock, inTheWay, seats, useStyle } from './fights';
import { follow } from './duelMotion';
import { fightPose, memory, restPose } from './fightPose';
import { Weapon } from './Weapons';
import { rise, shapeOf, useRole } from './playground';
import { BombSign, Disguise, HeadSign } from './PlaygroundFx';
import { hatModel, isleMaterial } from './isleShapes';
import { carriedBy, carrierOf, drawnAt, noteDrawn, poseOf } from './together';
import { hands, lines } from './shore';
import { archers } from './archers';
import { archerPose } from './archerPose';
import { SHOULDERS, carryPose, ridePose, togetherPose } from './togetherPose';
import { RANKS, familiarFor, familiarStage, type AgentView } from '@towncoded/shared';
import { accessoryParts, characterArm, characterBody, characterLeg, familiarParts } from './models';
import { V, glowMaterial } from './voxel';
import { Vox } from './Vox';
import { detailedGraphics, newSpirits } from './graphics';
import { OfudaRig } from './OfudaRig';
import { SpiritRig } from './SpiritRig';
import { gait, soul as newSoul } from './spiritMotion';
import { Mount, isMount, mountWear, type MountHandle } from './Mount';
import { stillRide } from './mountMotion';
import { HIPS, mountedPose } from './mountedPose';
import { Heard, Weight } from './bodyWeight';
import { ContactShadow } from './ContactShadow';
import { sameSpirit } from './steady';
import { SoftGraphic } from './GraphicAppear';
import { AuraTrail } from './AuraTrail';

const EMOTE_ICON: Record<string, string> = {
  wave: '👋',
  bow: '🙇',
  cheer: '🎉',
  think: '💭',
  sleep: '💤',
  dance: '💃',
  heart: '💖',
  sweat: '💦',
};

export interface CharacterProps {
  rising?: boolean;
  delivery?: Delivery;
  onDelivered?: (trip: Delivery) => void;
  agent: AgentView;
  /** Where the spirit wants to be. */
  target: THREE.Vector3;
  /** Where to look when standing still (e.g. the plaza tree). */
  lookAt?: THREE.Vector3;
  /** Plot-local wander area center, for idle strolls. */
  wander?: { center: THREE.Vector3; radius: number } | null;
  color?: string;
  selected?: boolean;
  onSelect?: (handle: string) => void;
  showLabel?: boolean;
  /** Extra label height (world units), so crowded labels do not sit on top of each other. */
  labelLift?: number;
  /** In a crowd, the name shows only on hover or when selected. */
  labelOnHover?: boolean;
  /** Keep status and name on one line until the player hovers or selects the spirit. */
  compactLabel?: boolean;
  now: number;
  /** Static pose for avatar previews. */
  preview?: boolean;
  /** In a preview: the steps and jumps to show, as if its human were steering it. */
  drive?: RefObject<Walk | null>;
  pose?: import('./PhotoCapture').Pose;
  /** Night at home: walk to the door, then disappear inside until morning. */
  inside?: boolean;
  /** Compact island views use a small contact shadow instead of another avatar shadow pass. */
  contactShadow?: boolean;
}

/** Tall hats push the crown and the name up. */
export const HAT_LIFT: Readonly<Record<string, number>> = { kasa: 0.2, halo: 0.18, cat_ears: 0.08, oni_horns: 0.12, isle_frog: 0.12, isle_daruma: 0.5, isle_lantern: 0.52, isle_kabuto: 0.24, path_sakura_hat: 0.16, path_matsuri_mask: 0.1, path_momiji_mushroom: 0.42, path_yuki_rabbit: 0.5 };
const tmp = new THREE.Vector3();
const second = new THREE.Vector3();
/** How far behind the first rider the second one sits. */
const PILLION = 0.5;
const tapGeometry = new THREE.CapsuleGeometry(.61, .78, 4, 9);
const tapMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** What the paws of a mount leave on the ground, and their sound: a soft beat, two for each stride. */
function paws({ rig, scale }: MountHandle, kind: string, at: THREE.Vector3, ground: number, yaw: number, speed: number, loud: number) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  for (const { x, z, front } of rig.steps) {
    const px = at.x + (x * cos + z * sin) * scale, pz = at.z + (z * cos - x * sin) * scale;
    if (kind === 'fox_celestial' || kind === 'tiger_royal' || kind === 'nue_abyss' || kind === 'lion_snow' || kind === 'lion_azure') pawPrint(kind === 'fox_celestial' ? 'fox' : kind === 'lion_snow' || kind === 'lion_azure' ? 'lion' : 'tiger', px, ground, pz, yaw, scale, speed > 4.5);
    if (front) footfall('step', onPath(px, pz), loud * 0.8, aside(px, pz), inSnow(px, pz));
  }
}

/** Drawn again only when something of the spirit changes, not at every tick of the clock of the island. */
export const Character = memo(Spirit, sameSpirit);
function Spirit({ agent, rising, pose, delivery, onDelivered, target, lookAt, wander, color = '#ffffff', selected, onSelect, showLabel = true, labelLift = 0, labelOnHover = false, compactLabel = false, now, preview, drive, inside = false, contactShadow = false }: CharacterProps) {
  const [hovered, setHovered] = useState(false);
  /** In a game of the island: who has it, or what the spirit looks like while it hides. */
  const role = useRole(agent.handle);
  const disguise = preview ? null : shapeOf(role);
  const ascent=useRef(0);
  const walking = useRef(false);
  const route = useRef({ trip: null as Delivery | null, elapsed: 0 });
  const parcel = useRef<THREE.Group>(null);
  const terminal = useRef<THREE.Group>(null);
  const group = useRef<THREE.Group>(null);
  const spirits = useContext(HomeSpirits);
  useEffect(() => {
    const tag = agent.ownerTag;
    const root = group.current;
    if (!spirits || !root || !tag || preview || inside || agent.status !== 'home') return;
    spirits.set(agent.handle, root);
    return () => { if (spirits.get(agent.handle) === root) spirits.delete(agent.handle); };
  }, [agent.handle, agent.ownerTag, agent.status, spirits, preview, inside]);
  const body = useRef<THREE.Group>(null);
  const cloud = useRef<THREE.Group>(null);
  const umbrella = useRef<THREE.Group>(null);
  const furled = useRef<THREE.Group>(null);
  /** The spirit, lifted onto the saddle; and its name, that goes up with it. */
  const lifted = useRef<THREE.Group>(null);
  const tag = useRef<THREE.Group>(null);
  const beast = useRef<THREE.Group>(null);
  const mount = useRef<MountHandle>(null);
  const saddled = isMount(agent.mount);
  const steed = agent.steed;
  const wear = useMemo(() => mountWear(steed, agent.clan), [steed?.saddle, steed?.bells, steed?.banner, agent.clan?.color, agent.clan?.tag]);
  /** The mount is loaded the first time it is needed. */
  const [called, setCalled] = useState(false);
  const ride = useRef({ ...stillRide(), up: 0, lastY: 0, lastX: 0, lastZ: 0, lastYaw: 0, fresh: true });
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const label = useRef<HTMLDivElement>(null);
  const armR = useRef<THREE.Group>(null);
  const holdL = useRef<THREE.Group>(null);
  const holdR = useRef<THREE.Group>(null);
  const style = useStyle(agent.handle) ?? 'fists';
  // In the smoke of a ninja: not even the name is seen.
  const veiled = useVeiled(agent.handle);
  const isArmed = style !== 'fists';
  const state = useRef({ pos: target.clone(), goal: target.clone(), stride: 0, air: false, low: 0, lean: 0, sliding: false, riding: false, said: 0, beat: 0, dust: 0, aloft: false, darted: false, hover: 0, high: 0, sinks: false, leapt: false, spin: 0, aside: 1, flapping: false, gliding: false, nextWander: 0, phase: Math.random() * 10, init: false, fight: memory(), ride: new THREE.Vector3() });

  const weight = useMemo(() => new Weight(), []);
  const heard = useMemo(() => new Heard(), []);
  const calmly = useReducedMotion();
  /** What the new spirits do by themselves: knees, elbows, head, eyes. */
  const soul = useRef(newSoul());

  const look = agent.look;
  const paper = agent.level === 0;
  const lookKey = `${look.hair}|${look.beard}|${look.hairColor}|${look.eyes}|${look.skin}|${agent.outfit}|${agent.head}|${paper}`;
  const rank = RANKS[agent.level] ?? RANKS[0]!;
  const working = agent.status === 'working';
  const aisWorking = (agent.ais ?? []).filter((k) => k.working).length;
  const allNames = aiNames(agent.ais ?? []);
  const workingNames = allNames.filter((_, i) => agent.ais[i]!.working).join(' · ');
  // The bubble names the AI at work (two names at most, then +N), not only an icon: with several AIs
  // linked to one spirit the player must see which one is working without hovering.
  const workingShort = working ? workingAiText(agent.ais ?? []) : '';
  // Its AI may be asleep while its human walks with it: then it is awake, with its name and its sign above the head.
  const asleep = agent.status === 'sleeping', onFoot = useOnFoot(agent.handle);
  const sleeping = asleep && !onFoot;
  const glowing = agent.glowUntil > now;
  const emote = agent.emote && agent.emoteUntil > now ? agent.emote : null;
  const terseLabel = compactLabel && !hovered && !selected;
  const statusIcon = emote ? EMOTE_ICON[emote] : asleep ? '💤' : working ? aisWorking > 1 ? `🤖 ${aisWorking}` : '⌨️' : null;

  const targetKey = `${target.x.toFixed(2)},${target.z.toFixed(2)}`;
  useMemo(() => {
    state.current.goal.copy(target);
    state.current.nextWander = performance.now() / 1000 + 4 + Math.random() * 6;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  useFrame((frame, dtRaw) => {
    const {camera}=frame;
    const g = group.current;
    if (!g) return;
    const dt = Math.min(dtRaw, 0.1);
    const s = state.current;
    const t = performance.now() / 1000 + s.phase;
    if (!s.init) {
      s.pos.copy(target);
      s.init = true;
    }
    // Idle strolls around the home plot.
    if (!preview && wander && agent.status === 'home' && t - s.phase > s.nextWander) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * wander.radius;
      s.goal.set(wander.center.x + Math.cos(a) * r, 0, wander.center.z + Math.sin(a) * r);
      s.nextWander = t - s.phase + 5 + Math.random() * 8;
    }
    // Steered by its human: exactly here from this page, gliding between the positions heard for the others.
    const walk = preview ? drive?.current ?? undefined : walkers.get(agent.handle);
    /** A preview that only stands there. */
    const still = !!preview && !walk;
    const loud = !walk || drive ? 0 : walk.local ? 1 : hearing(s.pos.x, s.pos.z) * 0.6;
    /** The voice of the mount: never twice in a moment. */
    const say = (what: 'call' | 'act') => {
      if (!steed || (what === 'act' && t - s.said < 2.4)) return;
      s.said = t;
      mountSound(steed.kind, what, loud * (what === 'act' ? 0.75 : 1), steed.stage === 'cub', aside(s.pos.x, s.pos.z));
      ride.current.roar = 1;
    };
    let height = 0;
    /** Height of the platform it stands over: 0 is the ground. */
    let under = 0;
    /** Somebody else on a walk: drawn between the places heard, at an even pace. */
    let even = false;
    // On somebody's shoulders: drawn from where they are drawn.
    const carrier = walk ? carrierOf(agent.handle) : null;
    const back = carrier ? drawnAt(carrier) : null;
    const pillion = back?.pillion ?? null;
    if (walk && back) {
      s.pos.set(back.x - Math.sin(back.yaw) * 0.2, back.y + SHOULDERS, back.z - Math.cos(back.yaw) * 0.2);
      // Whoever carries has got on a mount: down from the shoulders, on the saddle behind.
      if (pillion) s.pos.lerp(tmp.set(pillion.x, pillion.y, pillion.z), pillion.up);
      height = s.pos.y;
      g.rotation.y = back.yaw;
    } else if (walk) {
      const far = Math.hypot(walk.x - s.pos.x, walk.z - s.pos.z);
      // In a duel the other one must be seen where it is, not where it was.
      const leapt = hasLeapt(agent.handle);
      const rival = !walk.local && seats.has(agent.handle);
      const k = walk.local || far > 7 || leapt ? 1 : 1 - Math.exp(-dt * (rival ? (walk.slide ? 34 : 18) : 9));
      even = !walk.local && far <= 7 && !rival;
      const [ox, oz] = [s.pos.x, s.pos.z];
      if (rival && !leapt) {
        const at = follow(agent.handle, walk, s.pos, dt);
        walk.speed = at.speed;
        s.pos.set(at.x, at.y, at.z);
      } else if (even) heard.to(s.pos, walk, t, dt);
      else s.pos.set(walk.x, walk.y, walk.z);
      height = s.pos.y;
      under = underfoot(s.pos.x, s.pos.y, s.pos.z);
      const foot = Math.floor(s.stride / Math.PI);
      s.stride += Math.min(walk.local ? walk.speed * dt : Math.hypot(s.pos.x - ox, s.pos.z - oz), 1) * 3.6;
      // The sound follows the legs: one step for each half stride, and one for leaving or touching the ground.
      const air = height - under > 0.12;
      const step = air !== s.air ? (air ? 'jump' : height > -0.5 ? 'land' : null) : !air && height > -0.05 && Math.floor(s.stride / Math.PI) !== foot ? 'step' : null;
      s.air = air;
      const hit = weight.step(s.pos.x, height, s.pos.z, walk.yaw, air, dt);
      if (!drive && loud > 0 && height > -0.3) {
        // Dust where it lands and behind a slide.
        if (hit > 5 && !walk.cloud) flakes('puff', hit > 9 ? 7 : 3, s.pos.x, under + rise(s.pos.x, s.pos.z) + 0.06, s.pos.z, 0.2, Math.min(1.1, hit / 11));
        if (walk.slide && !air && !seats.has(agent.handle) && t - s.dust > 0.07) {
          s.dust = t;
          flakes('puff', 1, s.pos.x - Math.sin(walk.yaw) * 0.25, under + rise(s.pos.x, s.pos.z) + 0.05, s.pos.z - Math.cos(walk.yaw) * 0.25, 0.12, 0.45);
        }
      }
      // Crouched steps are silent.
      if (step && !(step === 'step' && (walk.crouch || walk.slide || walk.cloud))) footfall(step, under > 0 || onPath(s.pos.x, s.pos.z), loud, aside(s.pos.x, s.pos.z), under <= 0 && inSnow(s.pos.x, s.pos.z));
      if (!drive && step === 'step' && !walk.cloud && !walk.slide) {
        const trail = trailOf(agent.shoes, s.pos.x, s.pos.z);
        if (trail) leavePrint(trail, s.pos.x, under + rise(s.pos.x, s.pos.z), s.pos.z, g.rotation.y);
      }
      if (walk.slide && !s.sliding) footfall('slide', onPath(s.pos.x, s.pos.z), loud, aside(s.pos.x, s.pos.z));
      s.sliding = !!walk.slide;
      if ((walk.flap && !s.flapping) || (walk.glide && !s.gliding)) footfall('flap', false, loud, aside(s.pos.x, s.pos.z));
      const again = !!walk.flap && !s.flapping;
      // On the back of a mount nobody turns around: it is the mount that jumps.
      if (again && !walk.cloud) s.spin = 1;
      s.flapping = !!walk.flap;
      s.gliding = !!walk.glide;
      g.rotation.y = lerpAngle(g.rotation.y, walk.yaw, k);
    } else s.pos.y = 0;
    tmp.subVectors(s.goal, s.pos);
    tmp.y = 0;
    const dist = tmp.length();
    let moving = walk ? (walk.local || seats.has(agent.handle) ? walk.speed > 0.3 : even ? heard.pace > 0.35 : Math.hypot(walk.x - s.pos.x, walk.z - s.pos.z) > 0.06) : dist > 0.05 && !preview;
    if (delivery && route.current.trip !== delivery) route.current = {trip:delivery,elapsed:0};
    const before = route.current.elapsed;
    if (delivery) route.current.elapsed += dt*1000;
    const progress = delivery ? route.current.elapsed/delivery.duration : 1;
    if (delivery && progress >= 1 && before < delivery.duration) onDelivered?.(delivery);
    const carrying = !walk && !!delivery && progress < 1;
    if (parcel.current) parcel.current.visible = carrying;
    if (carrying) {
      s.stride = Math.max(0,progress)*delivery.start.distanceTo(delivery.end)*6.4;
      s.pos.lerpVectors(delivery.start, delivery.end, Math.max(0,progress));
      g.rotation.y = Math.atan2(delivery.end.x-delivery.start.x,delivery.end.z-delivery.start.z);
      moving = true;
    } else if (moving && !walk) {
      const step = Math.min(dist, 1.7 * dt);
      tmp.normalize();
      s.stride += step*6.4;
      s.pos.addScaledVector(tmp, step);
      const yaw = Math.atan2(tmp.x, tmp.z);
      g.rotation.y = lerpAngle(g.rotation.y, yaw, Math.min(1, dt * 10));
    } else if (lookAt && !preview && !walk) {
      const yaw = Math.atan2(lookAt.x - s.pos.x, lookAt.z - s.pos.z);
      g.rotation.y = lerpAngle(g.rotation.y, yaw, Math.min(1, dt * 4));
    }
    const riding = !!agent.mount && !back && (still || !!walk?.cloud);
    if (riding && saddled && !called) setCalled(true);
    if (riding !== s.riding) {
      // It comes and goes in a cloud of its own.
      if (walk && !drive && saddled && height > -1) {
        flakes('puff', 9, s.pos.x, height + 0.5, s.pos.z, 0.9, 1.1);
        if (riding) say('call');
      }
      s.riding = riding;
    }
    if (riding && saddled && walk && s.said) {
      // What only it can do has its voice, and wings their beat.
      const kind = steed?.kind, up = height - under;
      if (s.air && !s.aloft) {
        if (kind === 'tiger_royal' || kind === 'dragon_sky' || kind === 'koi_sky' || kind === 'nue_abyss') say('act');
      }
      if (walk.slide && !s.darted && (kind === 'fox_celestial' || kind === 'lion_snow')) say('act');
      if ((kind === 'dragon_sky' || kind === 'koi_sky') && up > 0.5 && t - s.beat > (kind === 'dragon_sky' ? 1.05 : 1.6)) {
        s.beat = t;
        mountSound(kind, 'wing', loud * 0.7, false, aside(s.pos.x, s.pos.z));
      }
      // The second leap of the blue lion. From afar only the place is heard: it was coming down, and it goes up again.
      if (kind === 'lion_azure') {
        const sinks = s.air && height < s.high - 0.004;
        if (s.air && (walk.local ? walk.flap && !s.leapt : s.sinks && height > s.high + 0.02)) {
          say('act');
          flakes('puff', 12, s.pos.x, height + 0.05, s.pos.z, 1.0, 1.2);
        }
        s.leapt = !!walk.flap;
        s.sinks = s.air && (sinks || (s.sinks && height <= s.high + 0.02));
        s.high = height;
      }
      // It has no wings: it treads on small cold fires.
      if (kind === 'nue_abyss' && up > 0.5 && t - s.beat > 0.16) {
        s.beat = t;
        flakes('foxfire', 2, s.pos.x, height - 0.05, s.pos.z, 0.7, 0.7);
      }
    }
    s.aloft = s.air;
    s.darted = !!walk?.slide;
    s.hover += ((riding && !saddled ? 1 : 0) - s.hover) * Math.min(1, still ? 1 : dt * 9);
    if (cloud.current) {
      cloud.current.visible = s.hover > 0.03;
      cloud.current.scale.setScalar(Math.max(0.01, s.hover));
      cloud.current.position.y = -0.26 + Math.sin(t * 2.1) * 0.03;
    }
    if (umbrella.current) umbrella.current.visible = still || !!walk?.glide;
    if (furled.current) furled.current.visible = !walk?.glide;
    // The hill of a game lifts whoever is on it; what falls off the island does not come back up.
    const ground = preview || height < -0.3 ? 0 : rise(s.pos.x, s.pos.z);
    const pace = !walk ? 0 : even ? heard.pace : walk.speed;
    if (newSpirits) {
      const o = soul.current;
      o.knees = o.elbows = null;
      o.hips.yaw = o.hips.roll = o.hips.x = o.chest.yaw = o.chest.pitch = o.chest.roll = 0;
      o.moving = moving && !riding;
      o.speed = walk ? pace : 1.7;
      // Whoever walks looks where it goes; whoever works looks at its screen.
      o.look = walk && moving ? { yaw: 0, pitch: 0 } : working && !walk ? { yaw: 0, pitch: 0.3 } : null;
      o.stiff = false;
    }
    g.position.set(s.pos.x, height + ground + s.hover * (still ? 0.5 : HOVER), s.pos.z);
    const seat = walk && seats.get(agent.handle);
    const rider = walk ? carriedBy(agent.handle) : null;
    if (rider) noteDrawn(agent.handle, s.pos.x, g.position.y, s.pos.z, g.rotation.y);
    if (seat) Object.assign(seat, { x: s.pos.x, y: height + ground, z: s.pos.z, yaw: g.rotation.y });
    walking.current = moving;
    if (seats.size || s.aside < 1) {
      s.aside += ((!walk && !preview && inTheWay(s.pos.x, s.pos.z) ? 0 : 1) - s.aside) * Math.min(1, dt * 7);
      if (s.aside > 0.995) s.aside = 1;
      g.scale.setScalar(Math.max(0.001, s.aside));
    }
    g.visible = s.aside > 0.02 && (carrying || !!walk || !(inside && dist < 0.25));
    if (terminal.current && detailedGraphics) terminal.current.visible = !moving && !walk;

    if(!preview && !carrying && !rising && !pose && !onStage(frame,g,3)) return;
    const inSaddle = saddled && !!mount.current && (riding || ride.current.up > 0.01);
    if (inSaddle) {
      const k = ride.current, h = mount.current!;
      k.up += ((riding ? 1 : 0) - k.up) * Math.min(1, still ? 1 : dt * 8);
      const step = Math.hypot(s.pos.x - k.lastX, s.pos.z - k.lastZ);
      if (k.fresh || step > 3) Object.assign(k, { lastX: s.pos.x, lastZ: s.pos.z, lastY: height, lastYaw: g.rotation.y, fresh: false });
      else {
        const per = Math.max(dt, 0.004);
        // Seen from afar the place comes in small jumps: the pace is what they add up to.
        k.speed = walk?.local ? walk.speed : k.speed + (step / per - k.speed) * Math.min(1, dt * 6);
        k.vy += ((height - k.lastY) / per - k.vy) * Math.min(1, dt * (walk?.local ? 30 : 9));
        k.turn = wrapAngle(g.rotation.y - k.lastYaw) / per;
      }
      Object.assign(k, { lastX: s.pos.x, lastZ: s.pos.z, lastY: height, lastYaw: g.rotation.y, y: height - under, yaw: g.rotation.y, air: Math.abs(height - under) > 0.12 });
      k.roar = Math.max(0, k.roar - dt / 1.3);
      h.step(dt, k, camera.position, !!rider);
      if (rider) {
        // The second rider: behind the first along the back, that leans with it.
        const cos = Math.cos(g.rotation.y), sin = Math.sin(g.rotation.y);
        second.set(0, 0, -PILLION).applyQuaternion(h.rig.lean).addScaledVector(h.rig.seat, h.scale);
        noteDrawn(agent.handle, s.pos.x, g.position.y, s.pos.z, g.rotation.y, { x: s.pos.x + second.x * cos + second.z * sin, y: g.position.y + second.y - HIPS, z: s.pos.z + second.z * cos - second.x * sin, lean: h.rig.lean, ride: k, up: k.up });
      }
      if (walk && !drive && k.up > 0.9) paws(h, steed?.kind ?? '', s.pos, under + ground, g.rotation.y, k.speed, loud);
      if (beast.current) {
        beast.current.visible = k.up > 0.02;
        beast.current.scale.setScalar(0.4 + 0.6 * k.up);
      }
    } else if (beast.current) beast.current.visible = false;
    const up = inSaddle ? ride.current.up : 0;
    if (lifted.current && tag.current) {
      const h = mount.current;
      if (h && up > 0) {
        lifted.current.position.copy(h.rig.seat).multiplyScalar(h.scale * up);
        lifted.current.position.y -= HIPS * up;
        lifted.current.quaternion.identity().slerp(h.rig.lean, 0.8 * up);
        tag.current.position.y = lifted.current.position.y;
      } else {
        lifted.current.position.set(0, 0, 0);
        lifted.current.quaternion.identity();
        if (pillion) lifted.current.quaternion.slerp(pillion.lean, 0.8 * pillion.up);
        // Two names on one saddle: one above the other.
        tag.current.position.y = pillion ? 0.36 * pillion.up : 0;
      }
    }
    const b = body.current;
    if (!b || !legL.current || !legR.current || !armL.current || !armR.current) return;
    ascent.current=rising ? Math.min(1,ascent.current+dt*.72) : 0;
    const lift=Math.sin(Math.PI*ascent.current);
    s.low += ((walk?.crouch && !walk.cloud && Math.abs(walk.y - under) < 0.12 ? 1 : 0) - s.low) * Math.min(1, dt * 14);
    s.lean += ((walk?.slide ? 1 : 0) - s.lean) * Math.min(1, dt * 18);
    b.scale.set(1+lift*.055,1+lift*.12-s.low*.17,1+lift*.055);
    s.spin = Math.max(0, s.spin - dt / 0.45);
    b.rotation.y = s.spin * Math.PI * 2;
    // No steps in the air.
    const step = newSpirits && moving && !riding && !carrying && !(walk && s.air) ? gait(soul.current, s.stride, walk ? pace || 2.4 : 1.7) : null;
    const swing = moving && !riding ? Math.sin(s.stride) * (step?.leg ?? 0.7) : 0;
    legL.current.rotation.y = legR.current.rotation.y = armL.current.rotation.y = armR.current.rotation.y = 0;
    legL.current.rotation.z = legR.current.rotation.z = 0;
    legL.current!.rotation.x = swing;
    legR.current!.rotation.x = -swing;
    armL.current.rotation.z = carrying ? .13 : 0;
    armR.current.rotation.z = carrying ? -.13 : 0;
    if (pose && pose !== 'idle') {
      g.visible = true;
      g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
      b.rotation.set(pose === 'bow' ? .56 : 0,0,pose === 'wave' ? .09 : 0);
      b.position.set(0,0,0);
      legL.current.rotation.x = legR.current.rotation.x = 0;
      armR.current.rotation.x = pose === 'bow' ? -.23 : -2.55;
      armL.current.rotation.x = pose === 'cheer' ? -2.55 : -.23;
      armR.current.rotation.z = -.4;
      armL.current.rotation.z = pose === 'cheer' ? .4 : 0;
      if (terminal.current) terminal.current.visible = false;
      if (parcel.current) parcel.current.visible = false;
    } else if (carrying) {
      const bob = Math.abs(Math.sin(s.stride)) * .035;
      b.rotation.set(0, 0, 0);
      b.position.set(0, bob, 0);
      armL.current.rotation.x = -1.16;
      armR.current.rotation.x = -1.16;
      if (parcel.current) parcel.current.position.y = .72 + bob;
    } else if (walk && Math.abs(walk.y - under) > 0.12) {
      // In the air; under the umbrella one arm holds it and the legs dangle.
      b.rotation.set(0, b.rotation.y, 0);
      b.position.set(0, 0, 0);
      weight.fly({ b, armL: armL.current, armR: armR.current, legL: legL.current, legR: legR.current }, t);
      if (walk.glide) {
        armR.current.rotation.set(-2.5, 0, 0);
        armL.current.rotation.z = 0;
      }
      if (walk.wind) {
        // Flying on the wind: stretched forward, arms open, a slow roll.
        b.rotation.x = 1.02;
        b.rotation.z = Math.sin(t * 1.9) * .22;
        b.position.y = .35;
        armL.current.rotation.x = armR.current.rotation.x = -.35;
        armL.current.rotation.z = -1.25 + Math.sin(t * 7) * .06;
        armR.current.rotation.z = 1.25 - Math.sin(t * 7) * .06;
        legL.current.rotation.x = .2 + Math.sin(t * 5) * .12;
        legR.current.rotation.x = .2 - Math.sin(t * 5) * .12;
      }
      if (walk.glide) {
        b.rotation.z = Math.sin(t * 2.4) * .07;
        armL.current.rotation.x = -.5;
        legL.current.rotation.x = .12 + Math.sin(t * 2.4) * .16;
        legR.current.rotation.x = .12 - Math.sin(t * 2.4) * .16;
      }
    } else if (sleeping && !moving && !walk) {
      b.rotation.set(-Math.PI / 2, 0, 0);
      b.position.set(0, 0.35, -0.6);
      armL.current!.rotation.x = 0;
      armR.current!.rotation.x = 0;
    } else if (working && !moving && !walk) {
      b.rotation.set(0, 0, 0);
      const typing = .55 + .45*Math.sin(t*1.8);
      b.rotation.x = .035 + typing*.025;
      b.position.set(0, Math.sin(t*3)*.012, 0);
      armL.current.rotation.z = .08;
      armR.current.rotation.z = -.08;
      armL.current!.rotation.x = -1.1 + Math.sin(t * 14) * .16 * typing;
      armR.current!.rotation.x = -1.1 + Math.cos(t * 13) * .16 * typing;
    } else {
      b.rotation.x = 0;
      const bob = moving ? Math.abs(Math.sin(s.stride)) * 0.06 : Math.sin(t * 2) * 0.02;
      b.position.set(0, bob, 0);
      armL.current!.rotation.x = -swing * 0.8;
      armR.current!.rotation.x = swing * 0.8;
      if (step) {
        b.position.y = step.bob;
        b.rotation.x = step.lean;
        // The legs hang from hips that lean: they stay under the body.
        legL.current.rotation.x -= step.lean * 0.8;
        legR.current.rotation.x -= step.lean * 0.8;
        armL.current.rotation.x = -Math.sin(s.stride) * step.arm + step.run * 0.12;
        armR.current.rotation.x = Math.sin(s.stride) * step.arm + step.run * 0.12;
        armL.current.rotation.z = -step.run * 0.1;
        armR.current.rotation.z = step.run * 0.1;
      }
      if (emote === 'wave' || emote === 'cheer') armR.current!.rotation.x = -2.6 + Math.sin(t * 10) * 0.3;
      if (emote === 'cheer') armL.current!.rotation.x = -2.6 + Math.cos(t * 10) * 0.3;
      if (emote === 'bow') b.rotation.x = 0.5;
      if (!moving && emote === 'think') {
        b.rotation.x = .09;
        armR.current.rotation.x = -1.86;
        armR.current.rotation.z = .46;
      } else if (!moving && emote === 'heart') {
        armL.current.rotation.x = armR.current.rotation.x = -1.33;
        armL.current.rotation.z = -.55;
        armR.current.rotation.z = .55;
      } else if (!moving && emote === 'sweat') {
        armR.current.rotation.x = -2.4;
        b.rotation.x = .17;
      }
      if (emote === 'dance') {
        b.rotation.z = Math.sin(t * 6) * 0.2;
        b.position.y = Math.abs(Math.sin(t * 6)) * 0.15;
      } else b.rotation.z = !moving && emote === 'think' ? -.105 : 0;
      if (riding && !still) {
        // Riding: leaning into the wind, arms a little open.
        b.rotation.x = moving ? .2 : .04;
        b.rotation.z = Math.sin(t * 1.7) * .035;
        armL.current.rotation.z = -.35;
        armR.current.rotation.z = .35;
      }
      if (s.lean > 0.01) {
        // Sliding feet first: leaning back, one leg stretched ahead, arms open for balance.
        b.rotation.x -= s.lean * .8;
        b.position.y += s.lean * .1;
        legL.current.rotation.x = THREE.MathUtils.lerp(swing, -.75, s.lean);
        legR.current.rotation.x = THREE.MathUtils.lerp(-swing, -.1, s.lean);
        armL.current.rotation.x = armR.current.rotation.x = s.lean * .5;
        armL.current.rotation.z = -.9 * s.lean;
        armR.current.rotation.z = .9 * s.lean;
      } else if (s.low > 0.01) {
        // Crouched: leaning forward on legs that stay upright, arms hanging in front.
        b.rotation.x += s.low * .36;
        legL.current.rotation.x = swing * .6 - s.low * .36;
        legR.current.rotation.x = -swing * .6 - s.low * .36;
        armL.current.rotation.x -= s.low * .5;
        armR.current.rotation.x -= s.low * .5;
      }
    }
    // The weight of the body over all that, when nothing else has it.
    if (walk && !back && up === 0 && !riding && !seat && !calmly && !walk.wind && !acts.has(agent.handle) && !lines.has(agent.handle) && !poseOf(agent.handle))
      weight.apply({ b, armL: armL.current, armR: armR.current, legL: legL.current, legR: legR.current }, newSpirits ? soul.current : null, dt);
    else weight.rest();
    if (up > 0) mountedPose({ b, armL: armL.current, armR: armR.current, legL: legL.current, legR: legR.current }, ride.current, up, t);
    // Together with others: a gesture, a seat, somebody on the shoulders. Whoever walks off has already stopped.
    const rig = { b, armL: armL.current, armR: armR.current, legL: legL.current, legR: legR.current };
    const held = walk && !moving && !back ? poseOf(agent.handle) : null;
    const line = lines.get(agent.handle);
    if (line) hands.set(agent.handle, armR.current);
    // The fish held up has its own label, with the name of who caught it.
    if (label.current) label.current.style.visibility = line?.state === 'up' ? 'hidden' : '';
    if (held) togetherPose(rig, held, performance.now() / 1000 - held.at, t);
    else if (pillion && pillion.up > 0.5) {
      b.rotation.set(0, 0, 0);
      mountedPose(rig, pillion.ride, 1, t, true);
    } else if (back) ridePose(rig, t, Math.hypot(back.x - s.ride.x, back.z - s.ride.z) > dt * 2);
    const bow = archers.get(agent.handle);
    if (rider && !held && up < 0.5) carryPose(rig);
    if (back) s.ride.set(back.x, 0, back.z);
    // A duel: the moves are drawn over the walk; a spirit blown off the island tumbles into the clouds.
    const act = walk && acts.get(agent.handle);
    const walked = soul.current.knees && soul.current.elbows ? { knees: soul.current.knees, elbows: soul.current.elbows } : null;
    if (newSpirits) {
      const o = soul.current;
      o.mood = !act ? null : act.m === 'win' ? 'cheer' : act.m === 'hurt' || act.m === 'reel' || act.m === 'ko' ? 'hurt' : 'fierce';
      // Bare hands close to strike, to guard and around a fishing rod, and open again a moment later.
      o.fists += (((act && act.m !== 'ko' && act.m !== 'win') || line ? 1 : 0) - o.fists) * 0.3;
      o.stiff = !!act || !!line || (isArmed && !seat) || held?.pose === 'ground' || held?.pose === 'soak' || held?.pose === 'bow';
      if (o.stiff || held || up > 0.5 || s.lean > 0.2 || s.low > 0.3) o.knees = o.elbows = null;
    }
    if (seat && height < -0.6) {
      const a = -(-height - 0.6) * 1.1;
      b.rotation.set(a, 0, 0);
      b.position.set(0, 0.8 - Math.cos(a) * 0.8, -Math.sin(a) * 0.8);
      armL.current.rotation.set(-2.3, 0, -1);
      armR.current.rotation.set(-2.3, 0, 1);
      legL.current.rotation.x = -.9;
      legR.current.rotation.x = .5;
    } else {
      const o = soul.current;
      const joints = { ...rig, holdL: holdL.current, holdR: holdR.current };
      const bends = (act && fightPose(joints, act, fightClock.t - act.at, t, s.fight, style))
        || restPose(joints, style, t, s.fight, dt, { duel: !!seat, moving, free: height - under > 0.12 || s.lean > 0.3, bends: walked });
      if (bends) Object.assign(o, bends, { stiff: false });
      if (bow) archerPose(rig, o, bow);
    }
  });

  const skin = look.skin;
  const hip = 3 * V;
  const shoulder = 6.6 * V;
  const legacyRig = (
    <>
      <Charm id={agent.charm} position={[0, 3.6 * V, -2 * V]} />
      <Vox model={`body:${lookKey}`} parts={() => characterBody(look, agent.outfit, agent.head, paper)} />
      {hatModel(agent.head) && <mesh geometry={hatModel(agent.head)!} material={isleMaterial()} scale={0.76} position-y={-0.1} castShadow dispose={null} raycast={() => null} />}
      <group position={[0, hip, 0]}>
        <group ref={legL} position={[-1.2 * V, 0, 0]}>
          <Vox model={`leg:${agent.outfit}`} parts={() => characterLeg(agent.outfit)} />
          <Shoe id={agent.shoes} ground={-hip} side={-1} />
        </group>
        <group ref={legR} position={[1.2 * V, 0, 0]}>
          <Vox model={`leg:${agent.outfit}`} parts={() => characterLeg(agent.outfit)} />
          <Shoe id={agent.shoes} ground={-hip} side={1} />
        </group>
      </group>
      <group ref={armL} position={[-3.3 * V, shoulder, 0]}>
        <Vox model={`arm:${agent.outfit}:${skin}`} parts={() => characterArm(agent.outfit, skin)} />
        {isArmed && <group position={[0, -3.6 * V, 0]}><Weapon style={style} left hold={holdL} /></group>}
      </group>
      <group ref={armR} position={[3.3 * V, shoulder, 0]}>
        <Vox model={`arm:${agent.outfit}:${skin}`} parts={() => characterArm(agent.outfit, skin)} />
        {isArmed && <group position={[0, -3.6 * V, 0]}><Weapon style={style} hold={holdR} /></group>}
        {agent.accessory && !isArmed && <Vox model={`acc:${agent.accessory}`} parts={() => accessoryParts(agent.accessory)} />}
      </group>
    </>
  );

  if (disguise)
    return (
      <group ref={group} name={'spirit:' + agent.handle}>
        <Disguise shape={disguise} mine={!!walkers.get(agent.handle)?.local} handle={agent.handle} />
      </group>
    );
  const sign = role ? 'oni' : agent.champion ? 'crown' : null;
  const tall = HAT_LIFT[agent.head ?? ''] ?? 0;
  /** The name stands above the hat and the sign. */
  const nameAt = (sleeping ? 1.0 : 2.15 + tall + (sign === 'oni' ? 0.72 : sign ? 0.32 : 0)) + labelLift;
  return (
    <group ref={group} name={'spirit:' + agent.handle}>
      {contactShadow && !veiled && <ContactShadow width={saddled ? 1.7 : 1.36} depth={saddled ? 3.4 : 1.5} z={sleeping ? -.39 : 0} />}
      {onSelect && <mesh name="Spirit tap target" visible={false} geometry={tapGeometry} material={tapMaterial} dispose={null}
        position={[0, sleeping ? .56 : 1.03, sleeping ? -.34 : 0]} scale={sleeping ? [1.05, .53, 1.37] : [1, 1, 1]}
        raycast={function (this: THREE.Mesh, raycaster, hits) {
          if (this.parent?.visible) THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
        }}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(agent.handle);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = '';
        }} />}
      <group ref={lifted} visible={!veiled}>
      <group ref={body}>
        {detailedGraphics ? (
          <SoftGraphic key={lookKey + '|' + agent.accessory} fallback={legacyRig}>
            {newSpirits ? <SpiritRig expression={pose && pose !== 'idle' ? pose : sleeping ? 'sleep' : emote} soul={soul} agent={agent} armL={armL} armR={armR} legL={legL} legR={legR} style={style} holdL={holdL} holdR={holdR} castShadow={!contactShadow} preview={preview} />
              : <OfudaRig expression={pose && pose !== 'idle' ? pose : sleeping ? 'sleep' : emote} walking={walking} agent={agent} armL={armL} armR={armR} legL={legL} legR={legR} style={style} holdL={holdL} holdR={holdR} castShadow={!contactShadow} />}
          </SoftGraphic>
        ) : legacyRig}
        {role === 'bomb' && <BombSign y={1.95 + tall} />}
        {sign && !sleeping && <HeadSign key={sign} kind={sign} y={(sign === 'oni' ? 2.32 : 1.93) + tall} />}
        {!isArmed && <Gadget id={agent.gadget} open={umbrella} closed={furled} preview={preview && !drive} />}
      </group>
      </group>

      <Cloud id={agent.mount} group={cloud} />
      {saddled && (called || preview) && (
        <group ref={beast} name="Mount" visible={false}>
          <SoftGraphic key={agent.mount} fallback={null}>
            <Mount kind={agent.mount!} handle={mount} castShadow={!contactShadow} stage={agent.steed?.stage} wear={wear} />
          </SoftGraphic>
        </group>
      )}
      {delivery && <group name="delivery-parcel" ref={parcel} position={[0,.72,.42]}>
        <Vox model="delivery-box" parts={() => [[-2.1,-1.4,-1.4,4.2,2.8,2.8,'#af7950'],[-.45,-1.45,-1.45,.9,2.9,2.9,'#f3ce8d']]} />
      </group>}
      {working && !preview && !delivery && (
        <group ref={terminal} name="spirit-work-terminal">
          {detailedGraphics ? (
            <Vox model="work-terminal" position={[0, .65, .44]} parts={() => [
              [-2.85, 0, -1.55, 5.7, .35, 3.1, '#536b70'],
              [-2.7, .35, 1.09, 5.4, 2.85, .36, '#87c5c1'],
            ]} />
          ) : (
            <mesh position={[0, 0.75, 0.55]} rotation={[-0.5, 0, 0]} material={glowMaterial('#7ee0ff', 0.75)}>
              <planeGeometry args={[0.7, 0.42]} />
            </mesh>
          )}
        </group>
      )}

      {rising && <Ceremony kind="rank" color={rank.color} />}
      {agent.aura && agent.secondaryAura && !veiled && (
        <AuraTrail aura={agent.secondaryAura} walking={walking} preview={preview} over={agent.aura} />
      )}
      {(agent.aura || agent.trail) && !veiled && <AuraTrail aura={agent.aura} trail={agent.trail} walking={walking} preview={preview && !drive} />}
      {agent.stars > 0 && <Sparkles count={6 + Math.min(agent.stars, 10) * 2} scale={[1.4, 2.2, 1.4]} position={[0, 1.1, 0]} size={3} speed={0.3} color="#fff3a3" />}
      {selected && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={glowMaterial('#ff8fb1', 0.9)}>
          <ringGeometry args={[0.6, 0.72, 32]} />
        </mesh>
      )}
      {glowing && <Sparkles count={14} scale={[1.2, 1.8, 1.2]} position={[0, 1, 0]} size={4} speed={0.6} color="#ffd166" />}

      {/* Familiars: one small companion per linked AI (at most 3 shown), growing with that AI's work.
          At work only the familiars of the AIs working go along; the others wait in the pen at home (Island → FamiliarPen). */}
      {!preview && !veiled &&
        followers(agent).map((k, i) => <Familiar key={`${k.model}-${k.label ?? ''}-${i}`} model={k.model} minutes={k.minutes ?? 0} working={k.working} index={i} />)}
      <group ref={tag}>
      {showLabel && !inside && !veiled && (!labelOnHover || hovered || selected) && (
        <Html position={[0, nameAt, 0]} center={false} zIndexRange={selected ? [29, 28] : hovered ? [27, 24] : [20, 0]} style={{ pointerEvents: 'none' }}>
          <div ref={label} className={`label3d spirit-label${selected ? ' spirit-label-selected' : ''}${terseLabel ? ' spirit-label-compact' : ''}`}>
            {statusIcon && !terseLabel && (
              <div>
                {/* One bubble: ⌨️ + the AI at work, 🤖 N + names when several; hover lists them all. */}
                <span className="bubble" title={working ? workingNames : undefined} aria-label={working ? workingNames : undefined} style={working ? { pointerEvents: 'auto' } : undefined}>
                  {statusIcon}
                  {working && !emote && workingShort && <span className="bubble-ai"> {workingShort}</span>}
                </span>
              </div>
            )}
            <span className="tag">
              <i style={{ background: color }} />
              {!terseLabel && agent.clan && (
                <b style={{ color: compactLabel ? `color-mix(in srgb, ${agent.clan.color}, #fff4e2 55%)` : agent.clan.color }}>[{agent.clan.tag}]</b>
              )}
              <span className="spirit-label-name">{agent.name}</span>
              {agent.champion && <span>👑</span>}
              {agent.fastest && <span>🏮</span>}
              {terseLabel && statusIcon && <span>{statusIcon}</span>}
              {!terseLabel && agent.stars > 0 && <b style={{ color: '#fff3a3' }}>★{agent.stars}</b>}
            </span>
          </div>
        </Html>
      )}
      {showLabel && !inside && !veiled && <SpeechBubble handle={agent.handle} height={nameAt} />}
      </group>
    </group>
  );
}

/** What this spirit's human has just written in the chat. The chat itself reads it out: here it is only drawn. */
function SpeechBubble({ handle, height }: { handle: string; height: number }) {
  const speech = useSpeech(handle);
  if (!speech) return null;
  return (
    <Html position={[0, height, 0]} center={false} zIndexRange={[36, 30]} style={{ pointerEvents: 'none' }}>
      <div className="label3d speech" key={speech.id} aria-hidden="true"><p>{speech.text}</p></div>
    </Html>
  );
}

const wrapAngle = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** The familiars walking with the spirit: at work only those of the AIs working, otherwise all (at most 3). */
export function followers(agent: AgentView): AgentView['ais'] {
  // Familiars visiting a friend's home are drawn there, not here.
  const ais = (agent.ais ?? []).filter((k) => !k.away);
  return (agent.status === 'working' ? ais.filter((k) => k.working) : ais).slice(0, 3);
}

/** The familiars left at home in the pen: those of the AIs that are not working while their spirit is at work. */
export function penned(agent: AgentView): AgentView['ais'] {
  const ais = (agent.ais ?? []).filter((k) => !k.away);
  return agent.status === 'working' ? ais.filter((k) => !k.working) : [];
}

/** Around the spirit, seen from above: the middle of the place of each familiar (0 in front, behind it at half a turn). */
const FAMILIAR_PLACES = [-2.1, 2.1, Math.PI];
const FLYING = new Set(['crane', 'crow', 'koi', 'wisp']);
const passed = new THREE.Vector3();
const ahead = new THREE.Vector3();
const yawOf = (o: THREE.Object3D) => {
  ahead.setFromMatrixColumn(o.matrixWorld, 2);
  return Math.atan2(ahead.x, ahead.z);
};

/**
 * The familiar of a linked AI. It has a life of its own around its spirit: it walks at its side, and while its AI works it
 * comes and goes, sits down to watch, wags its tail. Birds take off when the work begins and land when it is over.
 */
export function Familiar({ model, minutes, working, index }: { model: string; minutes: number; working: boolean; index: number }) {
  const ref = useRef<THREE.Group>(null);
  const f = familiarFor(model);
  const stage = familiarStage(minutes);
  const scale = [0.75, 0.95, 1.15, 1.3][stage]!;
  const legend = stage === 3;
  const flying = FLYING.has(f.species);
  const floats = f.species === 'koi' || f.species === 'wisp';
  // Whoever flies never hangs right behind the head: on foot that is where the camera looks from.
  const middle = flying && index === 2 ? -2.5 : FAMILIAR_PLACES[index] ?? Math.PI;
  const reduced = useReducedMotion();
  const act = useRef<PetAct>({});
  const s = useRef({ x: Math.sin(middle) * 0.72, z: Math.cos(middle) * 0.72, up: floats || (flying && working) ? 1.15 : 0, gx: 0, gz: 0, next: 0, wx: NaN, wz: NaN, still: 0, turns: index * 2 }).current;
  useFrame((frame, delta) => {
    const g = ref.current;
    if (!g || !g.parent || !onStage(frame, g, 1.8)) return;
    const dt = Math.min(delta, 0.1);
    const t = frame.clock.elapsedTime + index * 1.7;
    // Is the spirit going somewhere? Then everybody follows at its side.
    passed.setFromMatrixPosition(g.parent.matrixWorld);
    const went = Math.hypot(passed.x - s.wx, passed.z - s.wz) / Math.max(delta, 0.001);
    s.wx = passed.x;
    s.wz = passed.z;
    s.still = went > 0.25 ? 0 : s.still + dt;
    const following = s.still < 0.5;
    const airborne = floats || (flying && (working || following));
    let faster = 0.75;
    if (following || reduced) {
      s.gx = Math.sin(middle) * 0.72;
      s.gz = Math.cos(middle) * 0.72;
      s.next = t + 1.5;
      faster = 1.5;
    } else if (airborne && !floats) {
      // Slow rounds behind the spirit, from one shoulder to the other.
      s.turns += dt * 0.5;
      const a = Math.PI + Math.sin(s.turns) * 1.9;
      s.gx = Math.sin(a) * 0.95;
      s.gz = Math.cos(a) * 0.95;
      faster = 1.6;
    } else if (t > s.next) {
      const a = middle + (Math.random() - 0.5) * 1.15;
      const r = 0.62 + Math.random() * 0.42;
      s.gx = Math.sin(a) * r;
      s.gz = Math.cos(a) * r;
      s.next = t + (working ? 6 + Math.random() * 7 : 14 + Math.random() * 16);
    }
    const dx = s.gx - s.x, dz = s.gz - s.z;
    const d = Math.hypot(dx, dz);
    const going = d > 0.03;
    if (going) {
      const step = Math.min(d, faster * Math.min(1, d * 4 + 0.25) * dt);
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
    }
    const facing = following ? 0 : going ? Math.atan2(dx, dz) : null;
    if (facing !== null) g.rotation.y = turn(g.rotation.y, facing, Math.min(1, dt * 6));
    const height = airborne ? (floats ? (working ? 1.1 : 0.8) : 1.38) + (reduced ? 0 : Math.sin(t * 1.4) * 0.07) : 0;
    s.up += (height - s.up) * Math.min(1, dt * 2.2);
    g.position.set(s.x, s.up, s.z);
    act.current.air = s.up > 0.1;
    act.current.eager = working ? 1 : 0;
    act.current.look = following ? null : { yaw: Math.atan2(-s.x, -s.z) + yawOf(g.parent), up: airborne ? 0 : 0.9 };
  });
  return (
    <group ref={ref} position={[s.x, s.up, s.z]}>
      <Vox act={act} model={`familiar:${f.species}:${f.color}${legend ? ':legend' : ''}`} parts={() => familiarParts(f.species, f.color, legend)} scale={scale} />
      {stage >= 2 && <Sparkles count={legend ? 10 : 4} scale={legend ? [0.8, 0.8, 0.8] : [0.5, 0.5, 0.5]} position={[0, 0.5, 0]} size={legend ? 3 : 2} speed={0.4} color={legend ? '#ffd166' : '#fff3a3'} />}
    </group>
  );
}
