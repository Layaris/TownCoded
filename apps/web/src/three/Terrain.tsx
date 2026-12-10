import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PlotView, SeasonTheme } from '@towncoded/shared';
import { ISLAND_R, PLAZA_R, PLOT_HALF, onPath, plotPlacement, worldToPlotLocal } from './layout';
import { seeded, toonGradient } from './voxel';

interface Column {
  x: number;
  z: number;
  top: number;
  depth: number;
}

const GRASS: Record<SeasonTheme, string[]> = {
  sakura: ['#7ccf6a', '#6cc25d', '#86d677', '#74c865'],
  matsuri: ['#5fbf4f', '#53b244', '#6ac95a', '#58b84a'],
  momiji: ['#a8b85a', '#9aab4f', '#b5c266', '#c2a35a'],
  yuki: ['#f3f7fc', '#e8eef7', '#ffffff', '#dde6f2'],
};

/** Shape of the island: a lumpy disc whose underside tapers into a rocky point. */
export function islandColumns(seed: string, radius = ISLAND_R): Column[] {
  const r = seeded(seed);
  const bumps = Array.from({ length: 7 }, () => ({ a: r() * Math.PI * 2, s: 0.6 + r() * 1.8, w: 0.5 + r() * 0.8 }));
  const cols: Column[] = [];
  for (let x = -radius - 3; x <= radius + 3; x++) {
    for (let z = -radius - 3; z <= radius + 3; z++) {
      const d = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      let edge = radius;
      for (const b of bumps) edge += Math.cos(ang * b.w * 3 - b.a) * b.s * 0.5;
      if (d > edge) continue;
      const t = 1 - d / edge;
      const depth = 2 + Math.floor(Math.pow(t, 0.8) * (10 + r() * 6));
      cols.push({ x, z, top: 0, depth });
    }
  }
  return cols;
}

interface Props {
  season: SeasonTheme;
  plots: PlotView[];
  paved: boolean;
  seed?: string;
}

/** The island itself, drawn as instanced voxel tiles. */
export function Terrain({ season, plots, paved, seed = 'hanabira' }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const columns = useMemo(() => islandColumns(seed), [seed]);
  const count = useMemo(() => columns.reduce((s, c) => s + c.depth, 0), [columns]);
  const material = useMemo(() => new THREE.MeshToonMaterial({ gradientMap: toonGradient() }), []);
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const r = seeded(`${seed}-colors`);
    const grass = GRASS[season];
    const plotBySlot = new Map(plots.map((p) => [p.slot, p]));
    const plotSlots = [...plotBySlot.keys()];
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    let i = 0;
    for (const c of columns) {
      const d = Math.hypot(c.x, c.z);
      for (let k = 0; k < c.depth; k++) {
        const y = c.top - 0.5 - k;
        matrix.makeTranslation(c.x, y, c.z);
        m.setMatrixAt(i, matrix);
        if (k === 0) {
          let col = grass[Math.floor(r() * grass.length)]!;
          if (d < PLAZA_R) col = paved ? (r() > 0.5 ? '#c9c4b8' : '#bdb7aa') : r() > 0.35 ? '#c8a878' : grass[0]!;
          else if (onPath(c.x, c.z)) col = paved ? '#b8b2a5' : r() > 0.2 ? '#c4a374' : '#b8976a';
          else {
            for (const slot of plotSlots) {
              const [lx, lz] = worldToPlotLocal(slot, c.x, c.z);
              if (Math.abs(lx) <= PLOT_HALF && Math.abs(lz) <= PLOT_HALF) {
                const border = Math.abs(lx) > PLOT_HALF - 0.55 || Math.abs(lz) > PLOT_HALF - 0.55;
                col = border ? plotBySlot.get(slot)!.color : col;
                break;
              }
            }
          }
          color.set(col);
        } else if (k < 3) color.set(r() > 0.5 ? '#8a6a4a' : '#7d5f42');
        else {
          const g = 0.42 + r() * 0.12 - k * 0.012;
          color.setRGB(g * 0.95, g * 0.92, g * 1.05);
        }
        m.setColorAt(i, color);
        i++;
      }
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [columns, season, plots, paved, seed]);

  return <instancedMesh ref={mesh} args={[geometry, material, count]} castShadow={false} receiveShadow />;
}

/** Ground tiles under each plot are tinted; this helper is used for tests and labels. */
export function plotCenter(slot: number): [number, number] {
  const p = plotPlacement(slot);
  return [p.x, p.z];
}
