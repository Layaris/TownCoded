import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThree } from '@react-three/fiber';
import { THREADS, type Stitch } from '@towncoded/shared';

function brocade(aspect: number, night: boolean, motif?: Stitch['motif'], color?: number) {
  const cloth = document.createElement('canvas');
  const h = 384,
    w = Math.round(aspect * h);
  cloth.width = w;
  cloth.height = h;
  const ctx = cloth.getContext('2d')!;
  const halo = ctx.createRadialGradient(w * 0.5, h * 0.55, 30, w * 0.5, h * 0.55, Math.max(w * 0.56, 260));
  halo.addColorStop(0, night ? '#657781' : '#ffe4b8');
  halo.addColorStop(1, night ? '#142c40' : '#699594');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fde4b522';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < w + h; i += 6) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h, h);
    ctx.moveTo(i - h, 0);
    ctx.lineTo(i, h);
  }
  ctx.stroke();
  // Indigo cloth with a sample of the chosen thread at each edge of the frame.
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(sign < 0 ? w : 0, 0);
    ctx.scale(sign, 1);
    const band = Math.max(30, Math.min(w * 0.091, 70));
    ctx.fillStyle = color === 5 ? '#deac65' : '#24515a';
    ctx.fillRect(0, 0, band, h);
    ctx.fillStyle = '#edc480';
    ctx.fillRect(band, 0, 3, h);
    ctx.strokeStyle = '#ffdea3a8';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(band - 6, 0);
    ctx.lineTo(band - 6, h);
    ctx.stroke();
    if (motif && color != null) {
      ctx.setLineDash([]);
      ctx.strokeStyle = THREADS[color]!;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 12; i++) {
        const x = band * 0.46,
          y = i * 32 + 16,
          d = Math.min(10, band * 0.26);
        ctx.beginPath();
        if (motif === 'rice') {
          ctx.moveTo(x - 4, y - 7);
          ctx.lineTo(x + 3, y - 2);
          ctx.moveTo(x - 4, y + 7);
          ctx.lineTo(x + 3, y + 2);
        } else if (motif === 'diamond') {
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x + d, y);
          ctx.lineTo(x, y + 10);
          ctx.lineTo(x - d, y);
          ctx.closePath();
        } else {
          ctx.moveTo(x - d, y - 10);
          ctx.quadraticCurveTo(x + d * 1.8, y, x - d, y + 10);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  const texture = new CanvasTexture(cloth);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function AtelierCloth({ night, stitch }: { night: boolean; stitch?: Stitch }) {
  const ratio = useThree((s) => Math.max(0.5, Math.min(4, Math.round((8 * s.size.width) / Math.max(1, s.size.height)) / 8)));
  const picture = useMemo(() => brocade(ratio, night, stitch?.motif, stitch?.color), [ratio, night, stitch?.motif, stitch?.color]);
  useEffect(() => () => picture.dispose(), [picture]);
  return <primitive attach="background" object={picture} />;
}
