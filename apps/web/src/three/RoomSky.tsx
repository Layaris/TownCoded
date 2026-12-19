import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { seeded } from './voxel';

const tau = Math.PI * 2;

// Paint the horizon once, in screen space. Wide desktop panels and tall phone
// panels keep the same proportions for distant birds and stars.
function paintSky(aspect: number, night: boolean) {
  const sky = document.createElement('canvas');
  const h = 400,
    w = Math.round(aspect * h);
  sky.width = w;
  sky.height = h;
  const ctx = sky.getContext('2d')!;
  const rng = seeded('horizon-print');
  const base = ctx.createLinearGradient(0, 0, 0, h);
  const colors = night ? ['#172239', '#304260', '#8c7886', '#53607a', '#26354a'] : ['#83b7bd', '#bed6cf', '#ffdfae', '#e8d3a8', '#98afa4'];
  colors.forEach((color, i) => base.addColorStop([0, 0.33, 0.61, 0.73, 1][i]!, color));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const diskX = w - Math.min(0.14 * w, 142),
    diskY = 77;
  const halo = ctx.createRadialGradient(diskX, diskY, 18, diskX, diskY, 153);
  halo.addColorStop(0, night ? '#ffe9ac63' : '#fff5bfba');
  halo.addColorStop(1, '#ffeab500');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  const circle = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  };
  if (night) {
    for (let i = 0; i < w / 7; i++) {
      const x = rng() * w,
        y = rng() * 185;
      circle(x, y, 0.4 + rng() * 0.84, '#ffe8b6c9');
      if (i % 8 === 0) circle(x, y, 3.4, '#ffdc8d30');
    }
  }
  // Keep the sun and moon in the shoji window. Outside, use the same glow
  // behind distant birds by day and a cluster of bright stars at night.
  for (const [dx, dy, scale] of [
    [-42, -17, 0.5],
    [-16, -4, 0.73],
    [11, -14, 0.9],
    [31, -31, 0.53],
    [49, -36, 0.36],
  ] as const) {
    ctx.save();
    ctx.translate(diskX + dx, diskY + dy);
    ctx.scale(scale, scale);
    if (night) {
      circle(0, 0, 6, '#ffdc8d26');
      ctx.fillStyle = '#fff2d3';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.quadraticCurveTo(0.8, -1, 6, 0);
      ctx.quadraticCurveTo(0.8, 1, 0, 9);
      ctx.quadraticCurveTo(-0.8, 1, -6, 0);
      ctx.quadraticCurveTo(-0.8, -1, 0, -9);
      ctx.fill();
    } else {
      ctx.rotate(dy * 0.008);
      ctx.fillStyle = '#385d62';
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.quadraticCurveTo(-5, -6, 0, -1);
      ctx.quadraticCurveTo(6, -7, 15, -5);
      ctx.quadraticCurveTo(5, -4, 0, 3);
      ctx.quadraticCurveTo(-6, -4, -14, -6);
      ctx.fill();
    }
    ctx.restore();
  }
  // Broken, horizontal strips of mist like the gilded clouds of a folding screen.
  function kasumi(x: number, y: number, s: number) {
    ctx.lineCap = 'round';
    for (const [dx, dy, len, thick] of [
      [0, 0, 96, 7],
      [29, -9, 50, 7],
      [48, 10, 78, 3],
      [-26, 9, 48, 2],
    ] as const) {
      ctx.lineWidth = thick * s;
      ctx.strokeStyle = night ? '#e8c4965e' : '#fff8deac';
      ctx.beginPath();
      ctx.moveTo(x + dx * s, y + dy * s);
      ctx.lineTo(x + (dx + len) * s, y + dy * s);
      ctx.stroke();
    }
  }
  kasumi(diskX - 58, diskY + 16, 0.94);
  kasumi(w * 0.17 - 50, 52, 0.68);
  kasumi(-45, 124, 1.38);
  kasumi(w - 84, 147, 0.95);
  for (let layer = 0; layer < 3; layer++) {
    const tint = night ? ['#555579', '#3f4b68', '#293f58'] : ['#93b5b2', '#739c9d', '#527e80'];
    const y = 174 + layer * 46;
    ctx.fillStyle = tint[layer]!;
    ctx.beginPath();
    ctx.moveTo(-1, h);
    for (let x = 0; x <= w + 10; x += 7) {
      const peak = 33 * Math.cos(x * 0.018 + layer * 4) + 13 * Math.sin(x * 0.056 - layer) + 5 * rng();
      ctx.lineTo(x, y - peak);
    }
    ctx.lineTo(w + 10, h);
    ctx.fill();
    const fog = ctx.createLinearGradient(0, y - 52, 0, y + 78);
    fog.addColorStop(0, '#fff7dc00');
    fog.addColorStop(1, night ? '#8c94b255' : '#fff7d783');
    ctx.fillStyle = fog;
    ctx.fillRect(0, y - 52, w, h - y + 52);
  }
  const wash = ctx.createLinearGradient(0, 261, 0, h);
  wash.addColorStop(0, '#fff5d900');
  wash.addColorStop(1, night ? '#1e3449' : '#b3ba9f');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 261, w, h - 261);
  for (let i = 0; i < 48; i++) {
    const x = rng() * w,
      y = 285 + rng() * 108;
    ctx.fillStyle = night ? '#ffc58543' : '#fff2c486';
    ctx.fillRect(x, y, 5 + rng() * 40, 1.2);
  }
  // Clumps of pine at the frame edges. Keep the entire centre quiet for the furniture.
  for (const side of [-1, 1]) {
    ctx.save();
    if (side === -1) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    for (let n = 0; n < 7; n++) {
      const x = rng() * 0.125 * w,
        y = h - 7 - rng() * 50;
      const height = (1 - (x / w) * 6) * (62 + rng() * 105);
      ctx.fillStyle = night ? '#233650' : '#658f87';
      ctx.fillRect(x - 1, y - height, 2, height + 76);
      for (let i = 1; i <= 9; i++) {
        const level = y - height + i * height * 0.104;
        const d = height * (0.037 + i * 0.026);
        ctx.beginPath();
        ctx.moveTo(x, level - height * 0.128);
        ctx.lineTo(x + d, level + 6);
        ctx.lineTo(x - 1.18 * d, level + 5);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = night ? '#1d2e46' : '#4b7873';
    ctx.beginPath();
    ctx.moveTo(0, h - 54);
    ctx.quadraticCurveTo(0.062 * w, h - 24, 0.179 * w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    ctx.restore();
  }
  const paper = new CanvasTexture(sky);
  paper.colorSpace = SRGBColorSpace;
  return paper;
}

export function RoomSky({ night }: { night: boolean }) {
  const ratio = useThree((state) => Math.max(0.5, Math.min(4, Math.round((state.size.width / Math.max(1, state.size.height)) * 8) / 8)));
  const paper = useMemo(() => paintSky(ratio, night), [ratio, night]);
  useEffect(() => () => paper.dispose(), [paper]);
  return <primitive object={paper} attach="background" />;
}
