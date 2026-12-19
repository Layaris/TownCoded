import { CanvasTexture, SRGBColorSpace } from 'three';
import type { ClanEmblem, Print } from '@towncoded/shared';

// Single-ink textile crests. Paths occupy a 100 × 100 square and scale with the banner.
const silhouettes: Partial<Record<ClanEmblem, string>> = {
  crane:
    'M8 68Q22 51 38 50L17 22Q37 27 54 44Q63 48 69 40Q72 32 78 28Q85 24 89 31L98 34L86 35Q80 53 69 57Q55 63 45 58L25 76L32 62Z',
  wave: 'M7 61Q21 65 31 43Q43 16 68 21Q83 24 84 38Q77 29 69 35Q76 38 74 47Q66 39 62 46Q66 50 64 55Q57 48 50 55Q35 76 7 68ZM35 77Q53 64 64 65Q75 65 88 56Q80 77 59 75Q48 74 35 80Z',
  moon: 'M69 13A36 36 0 1 0 87 64Q67 73 51 54Q34 31 69 13Z',
  fox: 'M18 18L40 34Q50 30 60 34L82 18L77 49Q70 67 50 81Q30 67 23 49ZM29 47Q33 57 43 58L38 52ZM71 47L62 52L57 58Q68 56 71 47ZM45 70L50 75L55 70Z',
  torii:
    'M10 24Q50 33 90 24L86 32Q68 36 59 36V43H81V49H69L73 80H64L61 49H39L36 80H27L31 49H19V43H41V36Q22 34 14 32ZM40 43H60L59 37H41Z',
  koi: 'M13 61Q9 54 16 43Q31 25 55 36L67 30L63 41Q68 43 75 45L89 34L85 48L90 62L73 53Q62 66 43 66L49 74L35 68Q23 69 13 61ZM21 48A3 3 0 1 0 27 48A3 3 0 1 0 21 48Z',
  star: 'M50 12L59 38L87 39L65 56L73 83L50 67L27 83L35 56L13 39L41 38Z',
  dragon:
    'M11 63Q21 75 35 66Q45 58 37 55Q26 54 25 43Q25 29 43 23L40 12L51 20L58 10L59 22L75 24L90 36L85 43L72 43L77 54L65 48L57 52L59 43L70 36L58 31Q40 28 38 40Q37 46 49 48Q66 55 55 69Q37 88 11 69Z',
};
export function clanBannerPrint(color: string, emblem: ClanEmblem, print: Print = 'waves') {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 192, 256);
  g.fillStyle = 'rgba(30,43,51,.22)';
  g.fillRect(0, 0, 192, 256);
  for (let y = 1; y < 256; y += 4) {
    g.fillStyle = 'rgba(251,232,195,.07)';
    g.fillRect(0, y, 192, 1);
  }
  const pale = Number.parseInt(color.replace('#', ''), 16);
  const light = (pale >> 16) * 0.21 + ((pale >> 8) & 255) * 0.72 + (pale & 255) * 0.07 > 178;
  const ink = light ? '#3e514e' : '#f0ddb2';
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.strokeRect(8, 8, 176, 237);
  const border: Record<Print,string> = {
    waves: 'M0 12Q10 0 20 12T40 12M0 19Q10 7 20 19T40 19',
    peaks: 'M0 22L14 4L28 22M20 12L28 2L40 22',
    petals: 'M20 13Q6 5 20 1Q34 5 20 13Q7 24 20 25Q33 24 20 13Q2 25 5 13Q2 1 20 13Q38 25 35 13Q38 1 20 13Z',
    stars: 'M20 0L24 9L34 13L24 16L20 26L16 16L6 13L16 9Z',
  };
  const motif = new Path2D(border[print] ?? border.waves);
  for (const y of [13, 204, 218]) {
    g.save();
    g.translate(16,y);
    if (y === 218) g.globalAlpha = .45;
    for (let i = 0; i < 4; i++) {
      g.stroke(motif);
      g.translate(40,0);
    }
    g.restore();
  }
  g.translate(20, 40);
  g.scale(1.52, 1.52);
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineWidth = 2.1;
  g.beginPath();
  g.arc(50, 50, 46, 0, 2 * Math.PI);
  g.stroke();
  const path = silhouettes[emblem];
  if (path) g.fill(new Path2D(path), 'evenodd');
  if (emblem === 'sakura') {
    g.save();
    g.translate(50, 50);
    for (let i = 0; i < 5; i++) {
      g.fill(new Path2D('M0 -2C-10 -9 -15 -23 -7 -31L0 -28L7 -31C15 -23 10 -9 0 -2Z'));
      g.rotate((Math.PI * 2) / 5);
    }
    g.beginPath();
    g.arc(0, 0, 4.4, 0, 2 * Math.PI);
    g.fill();
    g.restore();
  }
  if (emblem === 'fan') {
    g.fill(new Path2D('M11 46Q48 6 89 46L51 77Z'));
    g.lineWidth = 1.4;
    g.strokeStyle = color;
    for (const x of [22, 35, 50, 65, 78]) {
      g.beginPath();
      g.moveTo(50, 75);
      g.lineTo(x, 36 + Math.abs(x - 50) * 0.23);
      g.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
