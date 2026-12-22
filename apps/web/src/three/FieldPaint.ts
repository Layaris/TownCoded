import * as THREE from 'three';
import type { PlotView, SeasonTheme } from '@towncoded/shared';
import { plotPlacement, ISLAND_R, PLOT_RING_R } from './layout';
import { seeded } from './voxel';

// Leave a white margin for the cliff faces, whose UVs all point at the corner.
const span = (ISLAND_R + 2) * 2;
export const LAWN_SPAN = span;
export function mapLawn(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 3) {
    if (pos.getY(i) !== 0 || pos.getY(i + 1) !== 0 || pos.getY(i + 2) !== 0) continue;
    for (let j = i; j < i + 3; j++) {
      uv[j * 2] = 0.5 + pos.getX(j) / span;
      uv[j * 2 + 1] = 0.5 - pos.getZ(j) / span;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** A single wash across the lawn. Baked shadows keep the homes grounded in lite mode.
 * Nothing here is attached to a frame loop or to the position of a moving spirit. */
export function fieldPaint(seed: string, season: SeasonTheme, plots: PlotView[], paved: boolean, lite: boolean) {
  const paper = document.createElement('canvas');
  const size = lite ? 512 : 768;
  paper.width = paper.height = size;
  const ctx = paper.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / span, size / span);
  const r = seeded(seed + ':dyes');
  const snow = season === 'yuki';
  function wash(x: number, z: number, w: number, h: number, col: string, alpha: number, angle = 0) {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(angle);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, col);
    g.addColorStop(0.42, col + 'a0');
    g.addColorStop(1, col + '00');
    ctx.fillStyle = g;
    ctx.globalAlpha = alpha;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const shade = snow ? '#6e91bb' : season === 'momiji' ? '#774739' : '#2e7973';
  const sun = snow ? '#fff7d5' : '#ffdb78';
  // Broad pools of warm and cool colour followed by drier flecks at the leaf scale.
  for (let i = 0; i < 104; i++) {
    const a = r() * Math.PI * 2,
      d = Math.sqrt(r()) * 19;
    wash(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 3, 0.75 + r() * 1.45, i % 3 ? shade : sun, snow ? 0.115 : 0.24, a + 0.9);
  }
  for (let j = 0; j < 520; j++) {
    const x = (r() - 0.5) * 38,
      z = (r() - 0.5) * 38;
    if (Math.hypot(x, z) > 19.2) continue;
    ctx.fillStyle = r() < 0.62 ? shade : sun;
    ctx.globalAlpha = snow ? 0.055 : 0.124;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const dx = x + r() * 0.93,
        dz = z + r() * 0.52,
        sz = 0.018 + r() * 0.078;
      ctx.moveTo(dx + sz, dz);
      ctx.ellipse(dx, dz, sz, sz * 0.56, r() * 2, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const path = snow ? '#657ba0' : paved ? '#70583e' : '#a3734a';
  wash(0, 0, 5.32, 5.32, snow ? '#7493b0' : '#ad783e', snow ? 0.22 : 0.35);
  wash(0, 0, 3.22, 3.22, '#364452', 0.48);
  const track = (weight: number, opacity: number) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = path;
    ctx.lineWidth = weight;
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.arc(0, 0, 4.05, 0, 2 * Math.PI);
    for (let slot = 0; slot < 12; slot++) {
      const p = plotPlacement(slot),
        x = p.x / PLOT_RING_R,
        z = p.z / PLOT_RING_R;
      ctx.moveTo(x * 4.16, z * 4.16);
      ctx.lineTo(x * 8.55, z * 8.55);
    }
    ctx.stroke();
  };
  track(1.28, 0.085);
  track(0.97, 0.16);
  track(0.71, 0.17);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    wash(Math.cos(a) * 5.5, Math.sin(a) * 5.5, 0.55, 0.58, '#393e36', 0.58);
  }
  for (const plot of plots) {
    const p = plotPlacement(plot.slot);
    if (Math.hypot(p.x, p.z) > ISLAND_R) continue;
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(-p.ry);
    const w = [1.6, 1.78, 2.36, 2.3, 2.49][plot.home] ?? 2;
    wash(-0.14, -1, w * 1.28, w, shade, 0.34);
    wash(0.06, -1.11, w, w * 0.85, '#40362b', 0.78);
    wash(0, 0.49, 0.74, 1.82, path, 0.28);
    for (const x of [-1.94, 1.94]) for (const z of [-1.94, 1.75]) wash(x, z, 0.45, 0.39, shade, 0.45);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(paper);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}
