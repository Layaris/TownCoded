import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { usableOf, type PlotView, type Usable } from '@towncoded/shared';
import { togetherSound } from '../sfx';
import { TAU, dot, ease, flatRing, paint, star, thinRing, useOwn, type Vec } from './fightShapes';
import { plotToWorld } from './layout';
import { DECOR_SPOTS } from './models';
import { TOUCH, carriedBy, onTogether, poseOf, setPose, useTogether } from './together';
import { useReducedMotion } from './useReducedMotion';
import { aside, hearing, walkers } from './walkers';
import { Vox } from './Vox';

type Fx = { id: number; born: number; kind: 'drum' | 'chime' | 'koi' | 'clap' | 'cabinet'; at: Vec; from: Vec; ry: number; n: number };
let serial = 0;
const seconds = () => performance.now() / 1000;
const LASTS: Record<Fx['kind'], number> = { drum: 0.75, chime: 1.9, koi: 2.5, clap: 0.8, cabinet: 1.2 };
const KIND: Record<Usable, Fx['kind']> = { taiko_drum: 'drum', wind_chime: 'chime', koi_pond: 'koi', arcade_cabinet: 'cabinet' };

/** What spirits do together: decorations played, high fives, dances. Empty while nothing happens. */
export function TogetherFx({ plots }: { plots: PlotView[] }) {
  const scene = useThree((s) => s.scene);
  const calm = useReducedMotion();
  const [list, setList] = useState<Fx[]>([]);
  const garden = useRef(plots);
  garden.current = plots;
  /** Decorations still moving after being touched. */
  const moving = useRef<{ group: THREE.Object3D; kind: Fx['kind']; at: number; rest: { sx: number; sy: number; sz: number; rz: number } }[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (f: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        f();
      }, ms);
      timers.add(id);
    };
    const add = (fx: Omit<Fx, 'id' | 'born'>) => {
      const id = ++serial;
      setList((l) => [...l.slice(-24), { ...fx, id, born: seconds() }]);
      later(() => setList((l) => l.filter((f) => f.id !== id)), LASTS[fx.kind] * 1000);
    };
    const near = (p: Vec) => Math.max(0.1, hearing(p.x, p.z));
    const off = onTogether((m) => {
      if (m.type === 'five') {
        const [a, b] = m.who.map((h) => walkers.get(h));
        if (!a || !b) return;
        // Face to face, whichever way they were looking.
        a.yaw = Math.atan2(b.x - a.x, b.z - a.z);
        b.yaw = a.yaw + Math.PI;
        const at = { x: (a.x + b.x) / 2, y: 1.72, z: (a.z + b.z) / 2 };
        later(() => {
          add({ kind: 'clap', at, from: at, ry: 0, n: 0 });
          togetherSound('clap', near(at));
        }, 290);
      }
      if (m.type === 'carry' && m.how === 'throw') {
        const w = walkers.get(m.by);
        if (w) togetherSound('throw', near(w));
      }
      if (m.type !== 'use') return;
      const [slot, spot] = m.at;
      const item = garden.current.find((p) => p.slot === slot)?.decor.find((d) => d.spot === spot)?.item;
      const what = item ? usableOf(item) : null;
      const who = walkers.get(m.handle);
      const [lx, lz] = DECOR_SPOTS[spot] ?? [0, 0];
      const at = plotToWorld(slot, lx, lz);
      // A page can say anything: only what is there, and only for a spirit standing by it.
      if (!what || !who || Math.hypot(who.x - at.x, who.z - at.z) > 2.6) return;
      who.yaw = Math.atan2(at.x - who.x, at.z - who.z);
      setPose(m.handle, TOUCH[what]);
      const n = poseOf(m.handle)?.n ?? 0;
      const kind = KIND[what];
      add({ kind, at: { x: at.x, y: 0, z: at.z }, from: { x: who.x, y: 1.1, z: who.z }, ry: who.yaw, n });
      const loud = near(at), side = aside(at.x, at.z);
      if (what === 'taiko_drum') later(() => togetherSound('taiko', loud, n, side), 70);
      else if (what === 'wind_chime') togetherSound('chime', loud, n, side);
      else if (what === 'koi_pond') {
        togetherSound('feed', loud, 0, side);
        [650, 980, 1350].forEach((ms) => later(() => togetherSound('splash', loud, 0, side), ms));
      } else togetherSound('coin', loud, n, side);
      const group = scene.getObjectByName(`decor:${slot}:${spot}`)?.children[0];
      if (group && !calm) {
        const old = moving.current.find((x) => x.group === group);
        if (old) old.at = seconds() + 0.07;
        else moving.current.push({ group, kind, at: seconds() + 0.07, rest: { sx: group.scale.x, sy: group.scale.y, sz: group.scale.z, rz: group.rotation.z } });
      }
    });
    return () => {
      off();
      timers.forEach(clearTimeout);
    };
  }, [scene, calm]);
  useFrame(() => {
    const now = seconds();
    for (const m of moving.current) {
      const t = Math.max(0, now - m.at);
      const { sx, sy, sz, rz } = m.rest;
      if (m.kind === 'drum') {
        const k = Math.exp(-t * 9) * Math.cos(t * 42) * 0.09;
        m.group.scale.set(sx * (1 + k), sy * (1 - k), sz * (1 + k));
      } else if (m.kind === 'chime') m.group.rotation.z = rz + Math.exp(-t * 1.6) * Math.sin(t * 9) * 0.16;
      if (t > 2.4) {
        m.group.scale.set(sx, sy, sz);
        m.group.rotation.z = rz;
      }
    }
    moving.current = moving.current.filter((m) => now - m.at <= 2.4);
  });
  return (
    <>
      {list.map((f) => <Seen key={f.id} fx={f} />)}
      <Dancers />
    </>
  );
}

function Seen({ fx }: { fx: Fx }) {
  if (fx.kind === 'drum') return <Drum fx={fx} />;
  if (fx.kind === 'chime') return <Chime fx={fx} />;
  if (fx.kind === 'koi') return <Koi fx={fx} />;
  if (fx.kind === 'clap') return <Clap fx={fx} />;
  return <Notes at={{ ...fx.at, y: 1.3 }} colors={['#7ee0ff', '#ff8fd0', '#ffe08a']} born={fx.born} n={4} lasts={LASTS.cabinet} />;
}

/** A word or a sign painted on a card that always faces the camera. */
const signs = new Map<string, THREE.CanvasTexture>();
export function sign(text: string): THREE.CanvasTexture {
  let map = signs.get(text);
  if (!map) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.font = `900 ${text.length > 1 ? 58 : 104}px "Hiragino Sans","Noto Sans JP",system-ui,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 14;
    g.strokeStyle = '#3a1d22';
    g.strokeText(text, 64, 68);
    g.fillStyle = '#ffffff';
    g.fillText(text, 64, 68);
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    signs.set(text, map);
  }
  return map;
}
/** Sprites rising from a place, one after the other. */
export function Rising({ text, at, colors, born, n, lasts, size = 0.42 }: { text: string[]; at: Vec; colors: string[]; born: number; n: number; lasts: number; size?: number }) {
  const group = useRef<THREE.Group>(null);
  const [mats] = useState(() => Array.from({ length: n }, (_, i) => new THREE.SpriteMaterial({ map: sign(text[i % text.length]!), color: colors[i % colors.length], transparent: true, opacity: 0, depthWrite: false, toneMapped: false })));
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame(() => {
    const t = seconds() - born;
    group.current?.children.forEach((s, i) => {
      const k = (t - (i / n) * lasts * 0.35) / (lasts * 0.65);
      s.visible = k > 0 && k < 1;
      if (!s.visible) return;
      const a = i * 2.4;
      s.position.set(Math.cos(a) * (0.25 + k * 0.4), ease(k) * 1.1, Math.sin(a) * (0.25 + k * 0.4));
      s.scale.setScalar(size * Math.min(1, k * 7));
      mats[i]!.opacity = 1 - k * k;
      mats[i]!.rotation = Math.sin(t * 5 + i) * 0.25;
    });
  });
  return <group ref={group} position={[at.x, at.y, at.z]}>{mats.map((m, i) => <sprite key={i} material={m} raycast={() => null} />)}</group>;
}
const Notes = (p: Omit<Parameters<typeof Rising>[0], 'text'>) => <Rising text={['♪', '♫']} {...p} />;

function Drum({ fx }: { fx: Fx }) {
  const rings = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ gold: paint('#ffd98a', 0.9), red: paint('#ff8a62', 0.8) }));
  useFrame(() => {
    const t = (seconds() - fx.born - 0.07) / 0.55;
    rings.current?.children.forEach((r, i) => {
      const k = t - i * 0.18;
      r.visible = k > 0 && k < 1;
      r.scale.setScalar(0.4 + ease(k) * 1.5);
      ((r as THREE.Mesh).material as THREE.Material).opacity = 0.85 * (1 - k);
    });
  });
  // On the skin that looks at whoever plays.
  return (
    <>
      <group ref={rings} position={[fx.at.x - Math.sin(fx.ry) * 0.3, 0.85, fx.at.z - Math.cos(fx.ry) * 0.3]} rotation={[0, fx.ry, 0]}>
        <mesh geometry={thinRing} material={m.gold} />
        <mesh geometry={thinRing} material={m.red} />
      </group>
      <Rising text={[fx.n % 2 ? 'カッ' : 'ドン']} at={{ x: fx.at.x, y: 1.35, z: fx.at.z }} colors={[fx.n % 2 ? '#8fe0ff' : '#ffb46a']} born={fx.born + 0.05} n={1} lasts={0.8} size={0.85} />
    </>
  );
}

function Chime({ fx }: { fx: Fx }) {
  const rings = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ a: paint('#c9f2ff', 0.7), b: paint('#c9f2ff', 0.7) }));
  useFrame(() => {
    const t = seconds() - fx.born;
    rings.current?.children.forEach((r, i) => {
      const k = (t - i * 0.42) / 1.2;
      r.visible = k > 0 && k < 1;
      r.scale.setScalar(0.3 + ease(k) * 1.7);
      ((r as THREE.Mesh).material as THREE.Material).opacity = 0.55 * (1 - k);
    });
  });
  return (
    <>
      <group ref={rings} position={[fx.at.x, 1.15, fx.at.z]}>
        <mesh geometry={flatRing} material={m.a} />
        <mesh geometry={flatRing} material={m.b} />
      </group>
      <Notes at={{ x: fx.at.x, y: 1.25, z: fx.at.z }} colors={['#c9f2ff', '#a8e6c8', '#fff3c4']} born={fx.born} n={5} lasts={LASTS.chime} size={0.36} />
    </>
  );
}

const KOI = ['#ff7a3c', '#fff4e6', '#ffb43c'];
const koiParts = (color: string): [number, number, number, number, number, number, string][] => [
  [-0.7, -0.6, -1.6, 1.4, 1.3, 3.2, color], [-0.5, -0.4, 1.6, 1, 0.9, 0.7, color], [-0.72, 0.1, -0.6, 1.44, 0.65, 1.2, color === '#fff4e6' ? '#ff7a3c' : '#fff4e6'],
  [-0.18, -0.7, -2.7, 0.36, 1.5, 1.2, color], [-0.15, 0.7, -0.6, 0.3, 0.5, 1.2, color], [-0.76, 0.1, 1.2, 0.2, 0.3, 0.3, '#1b1b22'], [0.56, 0.1, 1.2, 0.2, 0.3, 0.3, '#1b1b22'],
];
/** A handful of food, then the carp jump for it. */
function Koi({ fx }: { fx: Fx }) {
  const food = useRef<THREE.Group>(null);
  const fish = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ food: new THREE.MeshBasicMaterial({ color: '#b8753c' }), ring: paint('#e8ffff', 0.8) }));
  const paths = useMemo(() => KOI.map((_, i) => ({ a: fx.n * 1.3 + i * 2.1, start: 0.55 + i * 0.34, high: 0.75 + (i % 2) * 0.3 })), [fx.n]);
  useFrame(() => {
    const t = seconds() - fx.born;
    food.current?.children.forEach((g, i) => {
      const k = (t - 0.3) / 0.42;
      g.visible = k > 0 && k < 1.7;
      const x = fx.at.x + Math.cos(i * 2.4) * 0.09 * (i % 5), z = fx.at.z + Math.sin(i * 2.4) * 0.09 * (i % 5);
      const f = Math.min(1, k);
      g.position.set(THREE.MathUtils.lerp(fx.from.x, x, f), THREE.MathUtils.lerp(fx.from.y, 0.22, f) + Math.sin(f * Math.PI) * 0.5, THREE.MathUtils.lerp(fx.from.z, z, f));
    });
    paths.forEach((p, i) => {
      const k = (t - p.start) / 0.62;
      const g = fish.current?.children[i];
      const r = rings.current?.children[i];
      if (g) {
        g.visible = k > 0 && k < 1;
        const reach = (k - 0.5) * 0.72;
        g.position.set(fx.at.x + Math.sin(p.a) * reach, 0.12 + Math.sin(Math.max(0, k) * Math.PI) * p.high, fx.at.z + Math.cos(p.a) * reach);
        g.rotation.set(-Math.cos(k * Math.PI) * 1.15, p.a, Math.sin(k * 20) * 0.12, 'YXZ');
      }
      if (r) {
        const out = (t - p.start - 0.6) / 0.6;
        r.visible = out > 0 && out < 1;
        r.scale.setScalar(0.12 + ease(out) * 0.5);
        r.position.set(fx.at.x + Math.sin(p.a) * 0.33, 0.24, fx.at.z + Math.cos(p.a) * 0.33);
      }
    });
  });
  return (
    <>
      <group ref={food}>{Array.from({ length: 9 }, (_, i) => <mesh key={i} geometry={dot} material={m.food} scale={0.055} />)}</group>
      <group ref={fish}>{KOI.map((c) => <group key={c}><Vox original model={`koi-jump:${c}`} parts={() => koiParts(c)} scale={0.55} /></group>)}</group>
      <group ref={rings}>{KOI.map((c) => <mesh key={c} geometry={flatRing} material={m.ring} />)}</group>
    </>
  );
}

function Clap({ fx }: { fx: Fx }) {
  const group = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ star: paint('#fff0b0', 1), ring: paint('#ffcf5a', 0.9) }));
  useFrame(({ camera }) => {
    const g = group.current;
    if (!g) return;
    const t = (seconds() - fx.born) / 0.55;
    g.visible = t < 1;
    g.quaternion.copy(camera.quaternion);
    g.children[0]!.scale.setScalar(0.25 + ease(t) * 0.75);
    g.children[0]!.rotation.z = t * 0.5;
    g.children[1]!.scale.setScalar(0.2 + ease(t) * 1.3);
    m.star.opacity = 1 - t * t;
    m.ring.opacity = 0.9 * (1 - t);
  });
  return (
    <group ref={group} position={[fx.at.x, fx.at.y, fx.at.z]}>
      <mesh geometry={star} material={m.star} />
      <mesh geometry={thinRing} material={m.ring} />
    </group>
  );
}

/** Notes over whoever dances. */
function Dancers() {
  useTogether();
  const out: ReactNode[] = [];
  for (const [handle] of walkers) if (poseOf(handle)?.pose === 'dance' && !carriedBy(handle)) out.push(<Dancer key={handle} handle={handle} />);
  return <>{out}</>;
}
const DANCE = ['#ffd1e8', '#fff3a3', '#a9ecff'];
function Dancer({ handle }: { handle: string }) {
  const group = useRef<THREE.Group>(null);
  const [mats] = useState(() => DANCE.map((color, i) => new THREE.SpriteMaterial({ map: sign(i % 2 ? '♫' : '♪'), color, transparent: true, depthWrite: false, toneMapped: false })));
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame(() => {
    const w = walkers.get(handle);
    const g = group.current;
    if (!g) return;
    g.visible = !!w && poseOf(handle)?.pose === 'dance';
    if (!w || !g.visible) return;
    g.position.set(w.x, 1.5, w.z);
    const t = seconds();
    g.children.forEach((s, i) => {
      const k = (t * 0.45 + i / DANCE.length) % 1;
      const a = i * (TAU / 3) + Math.floor(t * 0.45 + i / DANCE.length) * 1.7;
      s.position.set(Math.cos(a) * 0.75, k * 1, Math.sin(a) * 0.75);
      s.scale.setScalar(0.36 * Math.min(1, k * 6));
      mats[i]!.opacity = 1 - k * k;
    });
  });
  return <group ref={group}>{mats.map((m, i) => <sprite key={i} material={m} raycast={() => null} />)}</group>;
}
