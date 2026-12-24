import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

const W = 512, H = 230;
/** A plaque of cedar under a small roof, like the ones hung at the shrines: a mallet and a cane of bamboo that turns green as the house grows. */
function drawMarker(percent: number) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (!ctx) return texture;
  const down = (y0: number, y1: number, ...stops: string[]) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  };
  const board = () => {
    ctx.beginPath();
    ctx.moveTo(34, 74);
    ctx.lineTo(256, 34);
    ctx.lineTo(478, 74);
    ctx.lineTo(478, 192);
    ctx.quadraticCurveTo(478, 204, 466, 204);
    ctx.lineTo(276, 204);
    ctx.lineTo(256, 224);
    ctx.lineTo(236, 204);
    ctx.lineTo(46, 204);
    ctx.quadraticCurveTo(34, 204, 34, 192);
    ctx.closePath();
  };
  board();
  ctx.fillStyle = down(34, 210, '#e6b876', '#d29a57', '#b87c40');
  ctx.fill();
  // The veins of the wood run along it and bend around two knots.
  ctx.save();
  board();
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    const y = 40 + i * 7.2;
    ctx.beginPath();
    for (let x = 30; x <= 482; x += 12) {
      const near = Math.exp(-(((x - 398) / 46) ** 2)) * Math.max(-1, Math.min(1, (y - 178) / 14)) * 9 * Math.exp(-(((y - 178) / 40) ** 2)) + Math.exp(-(((x - 96) / 40) ** 2)) * Math.max(-1, Math.min(1, (y - 88) / 12)) * 8 * Math.exp(-(((y - 88) / 36) ** 2));
      ctx.lineTo(x, y + Math.sin(x * .013 + i * 1.7) * 3 + near);
    }
    ctx.strokeStyle = i % 3 ? 'rgba(112,62,24,.20)' : 'rgba(255,232,180,.26)';
    ctx.lineWidth = i % 4 ? 1.5 : 3;
    ctx.stroke();
  }
  ctx.restore();
  board();
  ctx.strokeStyle = '#6d3f1d';
  ctx.lineWidth = 6;
  ctx.stroke();
  // The roof: dark lacquer, a golden edge.
  for (const [width, color, dy] of [[25, '#2c1d24', 0], [17, '#a5302a', -2], [4, '#ffd98a', -8]] as const) {
    ctx.beginPath();
    ctx.moveTo(12, 80 + dy);
    ctx.quadraticCurveTo(120, 62 + dy, 256, 28 + dy);
    ctx.quadraticCurveTo(392, 62 + dy, 500, 80 + dy);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(256, 25, 13, 0, 7);
  ctx.fillStyle = '#ffcf6b';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7b4a16';
  ctx.stroke();
  // The mallet of the carpenter.
  ctx.save();
  ctx.translate(98, 148);
  ctx.rotate(-.62);
  ctx.shadowColor = 'rgba(60,28,8,.55)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#7a4622';
  ctx.beginPath();
  ctx.roundRect(-7, -26, 14, 76, 6);
  ctx.fill();
  ctx.fillStyle = down(-46, -10, '#f7dda6', '#d9a45c', '#a8682f');
  ctx.beginPath();
  ctx.roundRect(-36, -46, 72, 36, 8);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  for (const x of [-28, 20]) {
    ctx.fillStyle = '#b5332b';
    ctx.fillRect(x, -46, 8, 36);
  }
  ctx.restore();
  // The bamboo, in four lengths.
  const x0 = 168, long = 280, y0 = 122, tall = 46;
  ctx.fillStyle = 'rgba(74,38,14,.60)';
  ctx.beginPath();
  ctx.roundRect(x0 - 7, y0 - 7, long + 14, tall + 14, 18);
  ctx.fill();
  const cane = (upTo: number, light: string, mid: string, dark: string, knot: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 2, y0 - 4, upTo + 2, tall + 8);
    ctx.clip();
    for (let i = 0; i < 4; i++) {
      const x = x0 + i * long / 4, w = long / 4;
      ctx.fillStyle = down(y0, y0 + tall, mid, light, mid, dark);
      ctx.beginPath();
      ctx.roundRect(x + 1, y0, w - 2, tall, [9, 9, 9, 9]);
      ctx.fill();
      ctx.fillStyle = knot;
      ctx.fillRect(x + w - 5, y0 - 1, 5, tall + 2);
    }
    ctx.restore();
  };
  cane(long, '#c9a873', '#a98450', '#7d5a30', '#6b4a26');
  if (percent > 0) {
    cane(long * percent / 100, '#c9f08a', '#7cc24a', '#3f8a34', '#2f6f2c');
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.roundRect(x0 + 6, y0 + 8, Math.max(4, long * percent / 100 - 12), 5, 3);
    ctx.fill();
  }
  return texture;
}

export function ConstructionMarker({ y, ratio }: { y: number; ratio: number }) {
  const percent = Math.round(ratio * 100);
  const texture = useMemo(() => drawMarker(percent), [percent]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite name="Home construction progress" position={[0, y, 0]} scale={[1.5, 1.5 * H / W, 1]} raycast={() => {}}>
      <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}
