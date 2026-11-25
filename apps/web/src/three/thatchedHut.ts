import type { Part } from './voxel';

const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): Part =>
  [x - w / 2, y, z - d / 2, w, h, d, color];

export function thatchedHut(accent: string): Part[] {
  const wood = '#745144';
  const paper = '#f6cd91';
  const parts: Part[] = [
    box(0, 0, 0, 16, .72, 14.2, '#706d6c'),
    box(0, .72, 0, 16, .68, 14.2, '#a87753'),
    box(0, 1.39, -.30, 13.5, 6.2, 11.1, '#d6b18b'),
    box(0, 1.40, 5.27, 3.2, 4.75, .22, '#42464a'),
    box(0, 4.4, 5.59, 3.8, 1.7, .23, accent),
    box(0, 7.34, 0, 14.1, .65, 12.4, wood),
  ];
  for (const x of [-6.55, 6.55]) {
    for (const z of [-5.55,5.16]) parts.push(box(x, 1.37, z, .9, 6.52, .9, wood));
  }
  for (const x of [-4.1, 4.1]) {
    parts.push(box(x, 3.15, 5.29, 3.18, 2.7, .32, wood), box(x, 3.40, 5.48, 2.60, 2.16, .20, paper));
    for (const dx of [-.57,.57]) parts.push(box(x+dx, 3.42, 5.60, .18, 2.12, .12, wood));
    parts.push(box(x, 4.45, 5.60, 2.58, .18, .12, wood));
  }
  const straw = ['#a5784d','#b88e58','#bf975d'];
  for (let step = 0; step < 8; step++) {
    const layer = 16 - step * 1.74;
    const y = 7.91 + step * .87;
    for (let i = 0; i < 8; i++) {
      const x = (i-3.5)*2.20;
      parts.push(box(x, y, 0, 2.22, .94, Math.max(2,layer), straw[(i + step*2)%3]!));
    }
  }
  parts.push(box(0, 14.7, 0, 17.9, .40, 1.65, wood));
  return parts;
}
