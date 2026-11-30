import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/** The sky and a reflected strip of daylight give the bronze, water and lacquer a readable edge. */
function CourtyardSky({ night }: { night: boolean }) {
  const { scene, invalidate } = useThree();
  useEffect(() => {
    const width = 96,
      height = 48,
      rgba = new Uint8Array(width * height * 4);
    const zenith = new THREE.Color(night ? '#687a99' : '#98bfce'),
      horizon = new THREE.Color(night ? '#b7bcc2' : '#ffebc9');
    const earth = new THREE.Color(night ? '#58625f' : '#b6b49b');
    const sample = new THREE.Color();
    for (let row = 0; row < height; row++)
      for (let col = 0; col < width; col++) {
        const v = row / (height - 1),
          u = col / width;
        if (v < 0.5) sample.copy(earth).lerp(horizon, v * v * 4);
        else sample.copy(horizon).lerp(zenith, (v - 0.5) * 2);
        const dx = (u - 0.65) * 5.6,
          dy = (v - 0.62) * 17;
        const reflection = Math.exp(-dx * dx - dy * dy) * (night ? 0.21 : 0.65);
        sample.r += reflection;
        sample.g += reflection * 0.92;
        sample.b += reflection * 0.75;
        sample.convertLinearToSRGB();
        const i = 4 * (row * width + col);
        rgba[i] = Math.min(255, Math.round(sample.r * 255));
        rgba[i + 1] = Math.min(255, Math.round(sample.g * 255));
        rgba[i + 2] = Math.min(255, Math.round(sample.b * 255));
        rgba[i + 3] = 255;
      }
    const sky = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.mapping = THREE.EquirectangularReflectionMapping;
    sky.needsUpdate = true;
    const prev = scene.environment,
      oldIntensity = scene.environmentIntensity;
    scene.environment = sky;
    scene.environmentIntensity = night ? 0.34 : 0.53;
    invalidate();
    return () => {
      scene.environment = prev;
      scene.environmentIntensity = oldIntensity;
      sky.dispose();
    };
  }, [scene, night, invalidate]);
  return null;
}
export function CourtyardLighting({ night = false }: { night?: boolean }) {
  return (
    <>
      <CourtyardSky night={night} />
      <hemisphereLight args={[night ? '#c6d8f2' : '#fff0d7', night ? '#8c958b' : '#adbda7', night ? 0.94 : 1.22]} />
      <directionalLight
        position={[-3.4, 8, 5.5]}
        intensity={night ? 0.91 : 1.91}
        color={night ? '#c4d9f9' : '#fff0d9'}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.014}
        shadow-bias={-0.0003}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <directionalLight position={[4.5, 2.4, -6]} color="#cedee6" intensity={night ? 0.2 : 0.29} />
    </>
  );
}
