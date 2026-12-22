import { useEffect, type MutableRefObject } from 'react';
import { useThree } from '@react-three/fiber';
import { glow } from './LampGlow';

export type Pose = 'idle' | 'wave' | 'cheer' | 'bow';
export type WorldShutter = MutableRefObject<((filter: string) => string) | null>;

/** The island and its sky, as they are on the screen, for the downloaded photo. */
export function PhotoCapture({ shutter }: { shutter: WorldShutter }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    shutter.current = (filter) => {
      const source = gl.domElement;
      const out = document.createElement('canvas');
      const scale = Math.min(1, 2048 / Math.max(source.width, source.height));
      out.width = Math.round(source.width * scale);
      out.height = Math.round(source.height * scale);
      const ctx = out.getContext('2d')!;
      ctx.filter = filter;
      gl.render(scene,camera);
      glow.paint?.(gl);
      ctx.drawImage(source,0,0,out.width,out.height);
      return out.toDataURL('image/jpeg',.93);
    };
    return () => { shutter.current = null; };
  }, [shutter, gl, camera, scene]);
  return null;
}
