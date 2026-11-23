import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { ITEM_BY_ID, RULES, WORK_BY_ID, type PlotView, type SeasonTheme, type WorkView } from '@towncoded/shared';
import { DECOR_SPOTS, decorParts, homeParts, petParts, treeParts, workParts } from './models';
import { ISLAND_R, LANTERN_POSTS, WORK_PLACES, plotPlacement, plotToWorld, workPlace } from './layout';
import { Terrain } from './Terrain';
import { V, glowMaterial, glowTexture, seeded } from './voxel';
import { Vox } from './Vox';

interface IslandProps {
  ascension: number;
  plots: PlotView[];
  completed: string[];
  work: WorkView | null;
  season: SeasonTheme;
  night: number;
  lang: 'en' | 'it';
  seed: string;
  showLabels: boolean;
}

export function Island({ ascension, plots, completed, work, season, night, lang, seed, showLabels }: IslandProps) {
  const done = useMemo(() => new Set(completed), [completed]);
  const plotKey = plots.map((p) => `${p.slot}:${p.color}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stablePlots = useMemo(() => plots, [plotKey]);

  return (
    <group>
      <Terrain season={season} plots={stablePlots} paved={done.has('stone_paths')} seed={seed} />
      <GreatTree season={season} />
      <Scenery season={season} seed={seed} />
      {plots.map((p) => (
        <Plot key={p.slot} plot={p} season={season} night={night} />
      ))}
      <Works done={done} night={night} />
      {work && <Construction work={work} lang={lang} showLabel={showLabels} />}
      {ascension > 0 && <Ascension level={ascension} />}
    </group>
  );
}

/**
 * Island ascension: every level adds a floating islet or crystal around the
 * island and a stronger glow underneath. There is no cap.
 */
function Ascension({ level }: { level: number }) {
  const ref = useRef<THREE.Group>(null);
  const shown = Math.min(level, 16);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = performance.now() / 40000;
  });
  return (
    <group>
      <group ref={ref}>
        {Array.from({ length: shown }, (_, i) => {
          const a = (i / shown) * Math.PI * 2;
          const r = 24 + (i % 3) * 3;
          const crystal = i % 2 === 1;
          return (
            <group key={i} position={[Math.cos(a) * r, 2 + (i % 4) * 2.5, Math.sin(a) * r]}>
              {crystal ? (
                <mesh material={glowMaterial(i % 4 === 1 ? '#7ee0ff' : '#ffb7c5', 0.9)} rotation={[0.5, i, 0.3]}>
                  <octahedronGeometry args={[0.9]} />
                </mesh>
              ) : (
                <Vox model="islet" parts={() => [[-12, -4, -12, 24, 4, 24, '#7ccf6a'], [-9, -9, -9, 18, 5, 18, '#8a6a4a'], [-5, -14, -5, 10, 5, 10, '#6e6a7a'], [-1, 0, -1, 2, 10, 2, '#6b4f3a'], [-6, 9, -6, 12, 6, 12, '#ffb7c5']]} />
              )}
            </group>
          );
        })}
      </group>
      <mesh position={[0, -14, 0]} rotation={[-Math.PI / 2, 0, 0]} material={glowMaterial('#ffe066', Math.min(0.15 + level * 0.04, 0.6))}>
        <circleGeometry args={[10 + Math.min(level, 20) * 0.6, 48]} />
      </mesh>
    </group>
  );
}

function GreatTree({ season }: { season: SeasonTheme }) {
  return <Vox model={`great-tree:${season}`} parts={() => treeParts('sakura', season, 'giant')} position={[0, 0, 0]} />;
}

function Scenery({ season, seed }: { season: SeasonTheme; seed: string }) {
  const trees = useMemo(() => {
    const r = seeded(`${seed}-trees`);
    const out: { x: number; z: number; kind: 'pine' | 'round' | 'sakura'; s: number }[] = [];
    const avoid = Object.values(WORK_PLACES).map((w) => [w.x, w.z] as const);
    for (let i = 0; i < 60 && out.length < 22; i++) {
      const a = r() * Math.PI * 2;
      const d = 14.2 + r() * (ISLAND_R - 15.5);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < 4.5)) continue;
      if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 2.2)) continue;
      out.push({ x, z, kind: r() > 0.55 ? 'pine' : r() > 0.4 ? 'round' : 'sakura', s: 0.8 + r() * 0.5 });
    }
    return out;
  }, [seed]);
  return (
    <group>
      {trees.map((t, i) => (
        <Vox key={i} model={`tree:${t.kind}:${season}`} parts={() => treeParts(t.kind, season, 'medium')} position={[t.x, 0, t.z]} scale={t.s} rotation={[0, i, 0]} />
      ))}
    </group>
  );
}

function Plot({ plot, season, night }: { plot: PlotView; season: SeasonTheme; night: number }) {
  const place = plotPlacement(plot.slot);
  const home = plotToWorld(plot.slot, 0, -1.1);
  return (
    <group>
      <Vox model={`home:${plot.home}:${plot.color}`} parts={() => homeParts(plot.home, plot.color)} position={home} rotation={[0, place.ry, 0]} />
      {plot.home > 0 && night > 0.4 && (
        <sprite position={[home.x, 1, home.z]} scale={[3, 3, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffcf7a" transparent opacity={0.35 * night} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
      {plot.decor.map((d) => {
        const spot = DECOR_SPOTS[d.spot] ?? DECOR_SPOTS[0]!;
        const pos = plotToWorld(plot.slot, spot[0], spot[1]);
        const item = ITEM_BY_ID.get(d.item);
        if (item?.slot === 'pet') return <Pet key={`${d.item}-${d.spot}`} id={d.item} home={pos} age={d.age ?? 0} />;
        const glows = d.item === 'stone_lantern' || d.item === 'golden_lantern' || d.item === 'arcade_cabinet';
        // Living decorations keep growing for two months.
        const living = d.item === 'sakura_tree' || d.item === 'bamboo' || d.item === 'bonsai';
        const grow = living ? 0.75 + Math.min(1, (d.age ?? 0) / 60) * 0.5 : 1;
        return (
          <group key={`${d.item}-${d.spot}`}>
            <Vox model={`decor:${d.item}:${season}`} parts={() => decorParts(d.item, season)} position={pos} rotation={[0, place.ry, 0]} scale={grow} />
            {glows && night > 0.3 && (
              <sprite position={[pos.x, 0.8, pos.z]} scale={[1.8, 1.8, 1]}>
                <spriteMaterial map={glowTexture()} color={d.item === 'arcade_cabinet' ? '#7ee0ff' : '#ffd27a'} transparent opacity={0.6 * night} depthWrite={false} blending={THREE.AdditiveBlending} />
              </sprite>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Pets grow: small as babies, full size as adults. */
function Pet({ id, home, age }: { id: string; home: THREE.Vector3; age: number }) {
  const growth = age < RULES.petYoungDays ? 0.6 : age < RULES.petAdultDays ? 0.8 : 1;
  const ref = useRef<THREE.Group>(null);
  const st = useRef({ goal: home.clone(), pos: home.clone(), next: 0, phase: Math.random() * 10 });
  const flying = id === 'baby_dragon';
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const s = st.current;
    const t = performance.now() / 1000;
    if (t > s.next) {
      const a = Math.random() * Math.PI * 2;
      s.goal.set(home.x + Math.cos(a) * 1.4, 0, home.z + Math.sin(a) * 1.4);
      s.next = t + 3 + Math.random() * 5;
    }
    const dx = s.goal.x - s.pos.x;
    const dz = s.goal.z - s.pos.z;
    const d = Math.hypot(dx, dz);
    const moving = d > 0.05;
    if (moving) {
      const step = Math.min(d, 1.1 * Math.min(dt, 0.1));
      s.pos.x += (dx / d) * step;
      s.pos.z += (dz / d) * step;
      g.rotation.y = Math.atan2(dx, dz);
    }
    const hop = moving ? Math.abs(Math.sin((t + s.phase) * 9)) * 0.12 : 0;
    g.position.set(s.pos.x, (flying ? 0.9 + Math.sin(t * 2 + s.phase) * 0.15 : 0) + hop, s.pos.z);
  });
  return (
    <group ref={ref}>
      <Vox model={`pet:${id}`} parts={() => petParts(id)} scale={growth} />
    </group>
  );
}

function Works({ done, night }: { done: Set<string>; night: number }) {
  return (
    <group>
      {done.has('paper_lanterns') &&
        LANTERN_POSTS.map((p, i) => (
          <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.ry, 0]}>
            <Vox model="work:paper_lantern_post" parts={() => workParts('paper_lantern_post')} />
            {night > 0.25 && (
              <sprite position={[2.2 * V, 8 * V, 0]} scale={[2.4, 2.4, 1]}>
                <spriteMaterial map={glowTexture()} color="#ff9a5b" transparent opacity={0.7 * night} depthWrite={false} blending={THREE.AdditiveBlending} />
              </sprite>
            )}
          </group>
        ))}
      {['well', 'notice_board', 'shrine', 'ramen_alley', 'onsen', 'arcade_hall', 'great_torii', 'sky_pagoda', 'sky_bridge'].map((id) => {
        if (!done.has(id)) return null;
        const p = WORK_PLACES[id]!;
        return <Vox key={id} model={`work:${id}`} parts={() => workParts(id)} position={[p.x, p.y ?? 0, p.z]} rotation={[0, p.ry, 0]} />;
      })}
      {done.has('onsen') && <Steam at={WORK_PLACES.onsen!} />}
    </group>
  );
}

function Steam({ at }: { at: { x: number; z: number } }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = performance.now() / 1000;
    ref.current?.children.forEach((c, i) => {
      const k = (t * 0.25 + i / 6) % 1;
      c.position.set(Math.sin(i * 2.1) * 0.8, 0.3 + k * 2.2, Math.cos(i * 1.7) * 0.6);
      const m = (c as THREE.Sprite).material as THREE.SpriteMaterial;
      m.opacity = 0.35 * (1 - k);
      c.scale.setScalar(0.8 + k * 1.6);
    });
  });
  return (
    <group ref={ref} position={[at.x, 0, at.z]}>
      {Array.from({ length: 6 }, (_, i) => (
        <sprite key={i}>
          <spriteMaterial map={glowTexture()} color="#ffffff" transparent depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

/** Scaffolding where the island's current public work is being built. */
function Construction({ work, lang, showLabel }: { work: WorkView; lang: 'en' | 'it'; showLabel: boolean }) {
  const p = workPlace(work.id);
  const pct = Math.min(100, Math.floor((work.funded / work.cost) * 100));
  const def = WORK_BY_ID.get(work.id);
  const h = 4 + Math.floor((pct / 100) * 10);
  return (
    <group position={[p.x, p.y ?? 0, p.z]} rotation={[0, p.ry, 0]}>
      {work.id !== 'stone_paths' && work.id !== 'paper_lanterns' && (
        <Vox
          model={`scaffold:${h}`}
          parts={() => {
            const parts: [number, number, number, number, number, number, string][] = [];
            for (const x of [-6, 6]) for (const z of [-5, 5]) parts.push([x - 0.4, 0, z - 0.4, 0.8, h, 0.8, '#c49a50']);
            for (let y = 3; y < h; y += 3) {
              parts.push([-6, y, -5.4, 12, 0.5, 0.8, '#a0703c']);
              parts.push([-6, y, 4.6, 12, 0.5, 0.8, '#a0703c']);
            }
            parts.push([-4, 0, -3, 8, 1.2, 6, '#9a9a92']);
            return parts;
          }}
        />
      )}
      {showLabel && (
        <Html position={[0, (h + 4) * V, 0]} zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
          <div className="label3d">
            <span className="tag work-label">
              🏗 {def?.name[lang] ?? work.id} · {pct}% · {work.funded}/{work.cost}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** Small decorative copies of the other islands, floating far away. */
export function DistantIsland({ position, name, population, active, onClick, season }: { position: [number, number, number]; name: string; population: number; active: boolean; onClick: () => void; season: SeasonTheme }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.y = position[1] + Math.sin(performance.now() / 1600 + position[0]) * 0.6;
  });
  const top = season === 'yuki' ? '#eef3fa' : '#7ccf6a';
  return (
    <group ref={ref} position={position} onClick={(e) => (e.stopPropagation(), onClick())}>
      <Vox
        model={`mini-island:${season}`}
        parts={() => {
          const p: [number, number, number, number, number, number, string][] = [];
          for (let i = 0; i < 6; i++) {
            const w = 40 - i * 6.5;
            p.push([-w / 2, -i * 4 - 4, -w / 2, w, 4, w, i === 0 ? '#8a6a4a' : '#6e6a7a']);
          }
          p.push([-20, 0, -20, 40, 2, 40, top]);
          p.push([-2, 2, -2, 4, 14, 4, '#6b4f3a'], [-9, 14, -9, 18, 8, 18, season === 'sakura' ? '#ffb7c5' : '#5bbf5f']);
          return p;
        }}
        scale={2}
        castShadow={false}
      />
      <Html position={[0, 9, 0]} center zIndexRange={[10, 0]}>
        <button className={`chip`} style={{ cursor: 'pointer', borderColor: active ? '#ff8fb1' : undefined }} onClick={onClick}>
          {name} · {population}
        </button>
      </Html>
    </group>
  );
}
