import * as THREE from 'three';
import { ABYSS_GATE, STATUE, type PlotView, type RingTheme } from '@towncoded/shared';
import { DOCK_ANGLE, ISLAND_R, PLOT_HALF, PLOT_RING_R, RINGS, WORK_PLACES, workPlace, islandReach, plotPlacement, ringSpot, shoreline } from './layout';
import { DECOR_SPOTS } from './models';
import { seeded } from './voxel';

/** On these rings nothing green grows. */
const BARE: readonly (RingTheme | null)[] = ['snow', 'volcano', 'sea'];
const HOME_WIDTH = [1.9, 2.8, 3.4, 3.4, 3.5];

/**
 * Where grass can grow, seen from above. Red: how thick. Green: how tall (short on the lots, so it never hides a
 * decoration). No grass on paths, under homes and public works, or in the water.
 */
export function grassMask(seed: string, plots: readonly PlotView[], works: readonly string[], rings: number, themes?: readonly (RingTheme | null)[]) {
  const reach = islandReach(rings) + 2.2;
  const size = rings ? 768 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.scale(size / (2 * reach), size / (2 * reach));
  ctx.translate(reach, reach);
  const disc = (x: number, z: number, r: number, color = '#000') => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const lane = (r: number, width: number) => {
    ctx.strokeStyle = '#000';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  for (let i = rings - 1; i >= 0; i--) {
    const ring = RINGS[i]!;
    disc(0, 0, ring.outer - .5, BARE.includes(themes?.[i] ?? null) ? '#000' : '#ffff00');
    lane(ring.lane, 1.75);
    for (const spot of ring.buildings) { const at = ringSpot(i, spot); disc(at.x, at.z, 3); }
  }
  ctx.fillStyle = '#ffff00';
  ctx.beginPath();
  for (const [i, { a, d }] of shoreline(ISLAND_R, seeded(seed)).entries()) ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (d - .3), Math.sin(a) * (d - .3));
  ctx.closePath();
  ctx.fill();
  // The plaza: short grass around the great tree, none on its stones.
  disc(0, 0, 3.6, '#b04000');
  disc(0, 0, 1.25);
  lane(4.05, 1.35);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let slot = 0; slot < 12; slot++) {
    const { x, z } = plotPlacement(slot);
    ctx.moveTo((x / PLOT_RING_R) * 4.2, (z / PLOT_RING_R) * 4.2);
    ctx.lineTo((x / PLOT_RING_R) * 9.1, (z / PLOT_RING_R) * 9.1);
  }
  ctx.stroke();
  for (const plot of plots) {
    const at = plotPlacement(plot.slot);
    ctx.save();
    ctx.translate(at.x, at.z);
    ctx.rotate(-at.ry);
    ctx.fillStyle = '#c05000';
    ctx.fillRect(-PLOT_HALF, -PLOT_HALF, PLOT_HALF * 2, PLOT_HALF * 2);
    const wide = HOME_WIDTH[plot.home] ?? 3;
    ctx.fillStyle = '#000';
    ctx.fillRect(-wide / 2, -1.1 - wide * .44, wide, wide * .88);
    // Door, sign, vegetable bed, workshop, pen.
    ctx.fillRect(-.5, -.4, 1, 3.2);
    ctx.fillRect(.75, .95, 1.5, 1.35);
    ctx.fillRect(-2.4, .8, 1.8, 1.7);
    if (plot.zen && plot.zen !== 'off') ctx.fillRect(-1.3, .5, 2.6, 1.6);
    for (const item of plot.decor) {
      const spot = DECOR_SPOTS[item.spot];
      if (spot) disc(spot[0], spot[1], item.item === 'koi_pond' ? .95 : .52);
    }
    ctx.restore();
  }
  disc(ABYSS_GATE.x, ABYSS_GATE.z, 1.75);
  for (const id of works) {
    // `site:…` is what is being built: its scaffold stands on bare ground (for a new ring, where the land will join).
    if (id.startsWith('site:')) { const at = workPlace(id.slice(5), rings); if (!at.y) disc(at.x, at.z, 1.9); continue; }
    const at = WORK_PLACES[id]; if (at && !at.y) disc(at.x, at.z, id === 'well' || id === 'notice_board' ? 1.05 : 2.3);
  }
  disc(STATUE.x, STATUE.z, 1);
  // The pier of the ferry, with the slabs in front of it (SpecialNights.tsx).
  const pier = islandReach(rings) - .71;
  ctx.save();
  ctx.translate(pier * Math.cos(DOCK_ANGLE), pier * Math.sin(DOCK_ANGLE));
  ctx.rotate(DOCK_ANGLE - Math.PI / 2);
  ctx.fillStyle = '#000';
  ctx.fillRect(-.85, -1.35, 1.7, 3);
  ctx.restore();
  // The springs of the two waterfalls.
  const edge = rings ? RINGS[Math.min(rings, RINGS.length) - 1]!.outer : ISLAND_R;
  for (const [angle, r] of [[.57, 2.5], [3.98, 1.7]] as const) disc(Math.sin(angle) * (edge - 1.4), Math.cos(angle) * (edge - 1.4), r);
  const mask = new THREE.CanvasTexture(canvas);
  mask.generateMipmaps = false;
  mask.minFilter = THREE.LinearFilter;
  return { mask, reach };
}
