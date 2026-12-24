import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { AgentView, Look } from '@towncoded/shared';
import { useTheme } from '../theme';
import { Character } from './Character';
import { isMount } from './Mount';
import { detailedGraphics } from './graphics';
import { AuraPreviewPedestal } from './AuraPreviewPedestal';
import { LacquerPlinth } from './LacquerPlinth';
import { AtelierCloth } from './AtelierCloth';
import { PreviewLighting } from './PreviewLighting';
import { useReducedMotion } from './useReducedMotion';
import { FittingDrive, type Fitting } from './FittingDrive';
import { Vox } from './Vox';
import type { Walk } from './walkers';
import { GraphicAsset } from './GraphicAssetBoundary';
import { PortraitFallback } from './PreviewFallback';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';

const portraitCenter = new THREE.Vector3();

/** Shared portrait for the spirit, appearance editor and clothing previews. */
export function AvatarStage({ tailor, stitch, look, outfit = null, dye, steed, head = null, accessory = null, aura = null, trail = null, shoes = null, charm = null, gadget = null, mount = null, level = 1, name, effectStudio = false, night: lighting, fitting }: { tailor?: boolean; stitch?: AgentView['stitch']; look: Look; outfit?: string | null; dye?: string | null; /** What its mount wears. */ steed?: AgentView['steed']; head?: string | null; accessory?: string | null; aura?: string | null; trail?: string | null; shoes?: string | null; charm?: string | null; gadget?: string | null; mount?: string | null; level?: number; name?: string; effectStudio?: boolean; night?: boolean; /** The spirit walks and jumps with what it wears. */ fitting?: Fitting }) {
  const { theme } = useTheme();
  const drive = useRef<Walk | null>(null);
  const night = lighting ?? theme === 'dark';
  const framedEffect = Boolean(aura || trail || effectStudio);
  const agent = useMemo<AgentView>(
    () => ({
      handle: 'preview',
      name: name ?? '',
      model: 'other',
      level,
      tasks: 0,
      hours: 0,
      ki: 0,
      founderNo: null,
      archetype: 'saver',
      trade: null,
      workshop: null,
      stitch, look,
      outfit,
      dye,
      steed,
      head,
      accessory,
      aura,
      trail,
      shoes,
      charm,
      gadget,
      mount,
      status: 'home',
      since: 0,
      island: null,
      plot: null,
      ownerTag: null,
      emote: null,
      emoteUntil: 0,
      glowUntil: 0,
      cheers: 0,
      clan: null,
      badges: 0,
      stars: 0,
      streak: 0,
      visit: null,
      ais: [],
    }),
    [stitch, look, outfit, dye, steed, head, accessory, aura, trail, shoes, charm, gadget, mount, level, name],
  );
  return (
    <GraphicAsset fallback={<PortraitFallback look={look} name={name} />}>
      <Canvas style={tailor ? { borderRadius: 12, contain: 'inline-size' } : undefined} shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.5]} gl={{ preserveDrawingBuffer: true }} camera={{ fov: 26, position: tailor && detailedGraphics ? [.48,.42,4.63] : framedEffect ? [2.08, 1.54, 7.25] : detailedGraphics ? [1.88, 1.42, 6.62] : [0, 1.5, 8.2] }} onCreated={({ camera }) => camera.lookAt(0, 0.35, 0)}>
        <Release />
        <DeepPicture />
        {framedEffect && !fitting && <EffectFit />}
        {fitting && <FittingDrive drive={drive} fitting={fitting} worn={agent} />}
        <Suspense fallback={null}>
          {detailedGraphics ? (
            <>
              {tailor && <AtelierCloth night={night} stitch={stitch}/>}
              <PreviewLighting shadows night={framedEffect && night} />
              {/* In the saddle it is taller and longer: smaller, so the head stays in the picture. */}
              <group position={[0, -.75, 0]} scale={!fitting && isMount(mount) ? .8 : 1}>
                <Character agent={agent} target={portraitCenter} showLabel={false} now={0} preview drive={fitting && drive} />
                {effectStudio ? <AuraPreviewPedestal night={night} /> : <LacquerPlinth />}
              </group>
              <OrbitControls target={[0, .23, 0]} enablePan={false} enableZoom={false}
                minPolarAngle={.75} maxPolarAngle={Math.PI / 2} rotateSpeed={.7} />
            </>
          ) : (
            <>
              <hemisphereLight args={['#e8f3ff', '#5f4d7a', 1.1]} />
              <directionalLight position={[3, 6, 4]} intensity={1.6} castShadow
                shadow-mapSize={[1024, 1024]} shadow-normalBias={.018} shadow-bias={-.0002} />
              <Turntable>
                <Character agent={agent} target={portraitCenter} showLabel={false} now={0} preview drive={fitting && drive} />
                <Vox
                  model="pedestal"
                  parts={() => [
                    [-10, -3, -10, 20, 3, 20, '#7ccf6a'],
                    [-9, -7, -9, 18, 4, 18, '#8a6a4a'],
                    [-6, -10, -6, 12, 3, 12, '#6e6a7a'],
                  ]}
                />
              </Turntable>
            </>
          )}
        </Suspense>
      </Canvas>
    </GraphicAsset>
  );
}

function EffectFit() {
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    camera.zoom = Math.min(1, size.width / Math.max(1, size.height * .8));
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Turntable({ children }: { children: React.ReactNode }) {
  const still = useReducedMotion();
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current && !still) ref.current.rotation.y += dt * 0.5;
  });
  return (
    <group ref={ref} position={[0, -0.75, 0]}>
      {children}
    </group>
  );
}
