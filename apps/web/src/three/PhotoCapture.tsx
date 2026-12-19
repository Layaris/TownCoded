import { useEffect, type MutableRefObject } from 'react';
import { useThree } from '@react-three/fiber';

export type Pose = 'idle' | 'wave' | 'cheer' | 'bow';
export type WorldShutter = MutableRefObject<((filter: string) => string) | null>;

/** The island sky is normally CSS. Composite the transparent world over a sky for the downloaded photo. */
export function PhotoCapture({ shutter, night }: { shutter: WorldShutter; night: number }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    shutter.current = (filter) => {
      const source = gl.domElement;
      const out = document.createElement('canvas');
      const scale = Math.min(1, 2048 / Math.max(source.width, source.height));
      out.width = Math.round(source.width * scale);
      out.height = Math.round(source.height * scale);
      const ctx = out.getContext('2d')!;
      const sky = ctx.createLinearGradient(0, 0, out.width*.55, out.height);
      sky.addColorStop(0, night > .8 ? '#101832' : night > .1 ? '#4c507f' : '#335c87');
      sky.addColorStop(.5, night > .8 ? '#283955' : night > .1 ? '#d48892' : '#7faccd');
      sky.addColorStop(1, night > .8 ? '#445373' : night > .1 ? '#ffd8ac' : '#c6dfe7');
      ctx.filter = filter;
      ctx.fillStyle = sky;
      ctx.fillRect(0,0,out.width,out.height);
      gl.render(scene,camera);
      ctx.drawImage(source,0,0,out.width,out.height);
      return out.toDataURL('image/jpeg',.93);
    };
    return () => { shutter.current = null; };
  }, [shutter, gl, camera, scene, night]);
  return null;
}
