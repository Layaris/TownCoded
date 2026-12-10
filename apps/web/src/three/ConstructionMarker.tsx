import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

function drawMarker(percent: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (!ctx) return texture;
  ctx.beginPath();
  ctx.moveTo(20, 12);
  ctx.lineTo(232, 12);
  ctx.quadraticCurveTo(246, 12, 246, 27);
  ctx.lineTo(246, 66);
  ctx.quadraticCurveTo(246, 79, 230, 79);
  ctx.lineTo(138, 79);
  ctx.lineTo(125, 90);
  ctx.lineTo(112, 79);
  ctx.lineTo(20, 79);
  ctx.quadraticCurveTo(8, 79, 8, 66);
  ctx.lineTo(8, 27);
  ctx.quadraticCurveTo(8, 12, 20, 12);
  ctx.fillStyle = '#303f3a';
  ctx.fill();
  ctx.strokeStyle = '#d9c59a';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#cf9d62';
  ctx.save();
  ctx.translate(43, 45);
  ctx.rotate(-.64);
  ctx.fillRect(-3, -16, 6, 34);
  ctx.fillStyle = '#ead2a4';
  ctx.fillRect(-13, -18, 25, 8);
  ctx.restore();

  ctx.fillStyle = '#6a7661';
  ctx.fillRect(75, 38, 148, 14);
  ctx.fillStyle = '#e7b970';
  ctx.fillRect(75, 38, Math.round(148 * percent / 100), 14);
  ctx.fillStyle = '#35423b';
  for (let i = 1; i < 4; i++) ctx.fillRect(75 + i * 37 - 1, 38, 2, 14);
  return texture;
}

export function ConstructionMarker({ y, ratio }: { y: number; ratio: number }) {
  const percent = Math.round(ratio * 100);
  const texture = useMemo(() => drawMarker(percent), [percent]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite name="Home construction progress" position={[0, y, 0]} scale={[1.61, .604, 1]} raycast={() => {}}>
      <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}
