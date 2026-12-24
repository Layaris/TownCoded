import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import * as THREE from 'three';
import { CLAN_BUILDINGS, CLAN_EMBLEMS, type ClanBuilding } from '@towncoded/shared';
import type { ClanDetail } from '../api';
import { useLang } from '../i18n';
import { useTheme } from '../theme';
import { CourtyardLighting } from './CourtyardLighting';
import { ClanCourtyardModel, PondSchool, BathSteam } from './ClanCourtyardModel';
import { cliffs, type Edge } from './cliffs';
import { handGrain } from './handGrain';
import { townLight } from './townLight';
import { mistTexture } from './voxel';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';

type Focus = 'bell' | 'court' | 'hall' | ClanBuilding | 'trophy';
type V3 = [number, number, number];
const plots: Record<Exclude<Focus, 'court'>, V3> = {
  bell: [.46,0,2.37],
  hall: [-1.18, 0, -1.49],
  dojo: [3.1, 0, -1.42],
  onsen: [-3.41, 0, 1.18],
  pond: [2.73, 0, 1.47],
  trophy: [-0.99, 0.008, 2.05],
};
const views: Record<Focus, { center: V3; size: V3; direction: V3 }> = {
  bell: {center:[.46,.8,2.37],size:[1.36,1.84,1.2],direction:[2.6,1.96,6]},
  court: { center: [0, 0.82, 0], size: [10.65, 3.36, 6.7], direction: [4.3, 5.6, 9.9] },
  hall: { center: [-1.18, 1.42, -1.41], size: [4.1, 3.05, 2.84], direction: [3.3, 2.85, 7.3] },
  dojo: { center: [3.1, 1.0, -1.42], size: [3.02, 2.18, 2.28], direction: [1.4, 2.1, 6.7] },
  onsen: { center: [-3.41, 0.46, 1.18], size: [2.64, 1.3, 2.0], direction: [2.2, 3.9, 5.9] },
  pond: { center: [2.73, 0.25, 1.47], size: [3.45, 0.78, 2.2], direction: [2.2, 4.6, 6.1] },
  trophy: { center: [-0.99, 0.58, 2.05], size: [1.28, 1.35, 0.78], direction: [2.2, 1.3, 5.7] },
};
function ViewCamera({ focus }: { focus: Focus }) {
  const { camera, size, invalidate } = useThree(),
    orbit = useRef<OrbitImpl>(null);
  const previous = useRef<{ focus: Focus; fit: number } | null>(null);
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera) || !size.height || !size.width) return;
    const { center, size: extent, direction } = views[focus];
    const target = new THREE.Vector3(...center),
      dir = new THREE.Vector3(...direction).normalize();
    const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    const span = (axis: THREE.Vector3) =>
      Math.abs(axis.x) * extent[0] + Math.abs(axis.y) * extent[1] + Math.abs(axis.z) * extent[2];
    let frameWidth = span(right),
      frameHeight = span(up);
    if (focus === 'court') {
      // The roof occupies a small part of the plan; fit the elevated roof and tree separately from the low paving.
      const boxes = [
        [0, -0.15, 0, 10.62, 0.33, 6.63],
        [0, -1.1, 0, 5, 1.6, 3],
        [-1.18, 1.5, -1.49, 3.97, 3.06, 2.55],
        [3.1, 1.04, -1.42, 3.06, 2.22, 2.25],
        [-3.88, 1.11, -1.48, 2.59, 2.54, 2.34],
        [-3.41, 0.6, 1.18, 2.62, 1.22, 1.95],
        [2.73, 0.39, 1.47, 3.43, 0.8, 2.18],
        [-0.99, 0.57, 2.05, 1.34, 1.2, 0.78],
      ];
      const points = boxes.flatMap(([x, y, z, w, h, d]) =>
        [-1, 1].flatMap((a) =>
          [-1, 1].flatMap((b) =>
            [-1, 1].map((c) => new THREE.Vector3(x! + (a * w!) / 2, y! + (b * h!) / 2, z! + (c * d!) / 2)),
          ),
        ),
      );
      const horizontal = points.map((p) => p.dot(right)),
        vertical = points.map((p) => p.dot(up));
      const left = Math.min(...horizontal),
        bottom = Math.min(...vertical);
      frameWidth = Math.max(...horizontal) - left;
      frameHeight = Math.max(...vertical) - bottom;
      target
        .addScaledVector(right, left + frameWidth / 2 - target.dot(right))
        .addScaledVector(up, bottom + frameHeight / 2 - target.dot(up));
    }
    const fit = Math.min(size.width / frameWidth, size.height / frameHeight) * 0.935;
    const prev = previous.current;
    if (!prev || prev.focus !== focus) {
      camera.position.copy(target).addScaledVector(dir, 24);
      camera.lookAt(target);
      orbit.current?.target.copy(target);
      camera.zoom = fit;
    } else camera.zoom *= fit / prev.fit;
    if (orbit.current) {
      orbit.current.minZoom = fit * 0.72;
      orbit.current.maxZoom = fit * 3.8;
      orbit.current.update();
    }
    camera.updateProjectionMatrix();
    previous.current = { focus, fit };
    invalidate();
  }, [focus, size.width, size.height, camera, invalidate]);
  return (
    <OrbitControls
      makeDefault
      ref={orbit}
      enablePan={false}
      enableDamping
      minPolarAngle={0.32}
      maxPolarAngle={1.34}
      minAzimuthAngle={-1.17}
      maxAzimuthAngle={1.29}
    />
  );
}
/** The courtyard of a clan floats like every island: clouds pass under it and lick its stones. */
const CLOUDS = Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.399963, r = .62 + .42 * ((i * 7) % 26) / 26;
  return { x: Math.cos(a) * 6.6 * r, z: Math.sin(a) * 4.6 * r, y: -1.75 - ((i * 5) % 7) * .16, size: 3.1 + ((i * 11) % 9) * .28, turn: i * 1.3 };
});
function SeaOfClouds({ night, still }: { night: boolean; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still) return;
    group.current?.children.forEach((c, i) => {
      const { x, turn } = CLOUDS[i]!;
      c.position.x = x + .35 * Math.sin(clock.elapsedTime * .09 + turn);
      (c as THREE.Sprite).material.rotation = turn + .12 * Math.sin(clock.elapsedTime * .05 + turn);
    });
  });
  return (
    <group ref={group}>
      {CLOUDS.map(({ x, y, z, size, turn }, i) => (
        <sprite key={i} position={[x, y, z]} scale={[size, size * .72, 1]} raycast={() => {}}>
          <spriteMaterial map={mistTexture()} color={night ? '#8ea2c8' : '#ffffff'} transparent opacity={night ? .5 : .85} rotation={turn} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}
/** The rim of the paving, a little inside its stones: the rock starts right under them. */
const RIM: Edge[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sz], corner) => {
  const W = 5.18, D = 3.17, r = .72, long = corner % 2 ? 9 : 15;
  const arc = Array.from({ length: 5 }, (_, i) => { const a = (corner + i / 4) * Math.PI / 2; return { x: sx! * (W - r) + Math.cos(a) * r, z: sz! * (D - r) + Math.sin(a) * r }; });
  const next = [[-1, 1], [-1, -1], [1, -1], [1, 1]][corner]!, a = (corner + 1) * Math.PI / 2, end = arc[4]!;
  const to = { x: next[0]! * (W - r) + Math.cos(a) * r, z: next[1]! * (D - r) + Math.sin(a) * r };
  return [...arc, ...Array.from({ length: long }, (_, i) => ({ x: end.x + (to.x - end.x) * (i + 1) / (long + 1), z: end.z + (to.z - end.z) * (i + 1) / (long + 1) }))];
});
let bedrock: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null;
/** What the courtyard stands on: a floating rock like that of every island. */
function Bedrock() {
  const { geometry, material } = (bedrock ??= (() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
    m.onBeforeCompile = (shader) => { handGrain(shader); townLight(shader); };
    m.customProgramCacheKey = () => 'courtyard-rock';
    return { geometry: cliffs(RIM, 3.1, 'courtyard:cliffs', .95), material: m };
  })());
  return <mesh geometry={geometry} material={material} position={[0, -.2, 0]} receiveShadow raycast={() => {}} dispose={null} />;
}
type HallData = Pick<ClanDetail, 'tag' | 'color' | 'emblem' | 'buildings' | 'ribbons' | 'print'>;

export function ClanCourtyard({ clan, visible }: { clan: HallData; visible: boolean }) {
  const { theme } = useTheme();
  const { t } = useLang();
  const night = theme === 'dark';
  const [selected, choose] = useState<Focus>('court');
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(mm.matches);
    mm.addEventListener('change', change);
    return () => mm.removeEventListener('change', change);
  }, []);
  const emblem = CLAN_EMBLEMS.find((e) => e === clan.emblem) ?? 'sakura';
  const built = CLAN_BUILDINGS.filter((b) => clan.buildings.includes(b));
  const cup = (clan.ribbons.cup ?? 0) > 0;
  const pieces: Exclude<Focus, 'court'>[] = ['hall', ...built, ...(built.length===CLAN_BUILDINGS.length?['bell' as const]:[]), ...(cup ? ['trophy' as const] : [])];
  const focus = selected === 'court' || pieces.includes(selected) ? selected : 'court';
  const labels: Record<Focus, string> = {
    bell:t.keepsake.bell,
    court: t.clanHall.courtyard,
    hall: t.clanHall.title,
    dojo: t.clanHall.building.dojo!,
    onsen: t.clanHall.building.onsen!,
    pond: t.clanHall.building.pond!,
    trophy: t.clanHall.fishingTrophy,
  };
  return (
    <div className="panel card stack" style={{ gap: 10 }}>
      <div role="group" aria-label={labels.court} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {(['court', ...pieces] as Focus[]).map((piece) => (
          <button
            key={piece}
            type="button"
            className={'btn small' + (piece === focus ? ' primary' : '')}
            aria-pressed={piece === focus}
            onClick={() => choose(piece)}
          >
            {labels[piece]}
          </button>
        ))}
      </div>
      <small>{built.length===CLAN_BUILDINGS.length ? t.keepsake.bell : t.keepsake.unlock} · {built.length}/{CLAN_BUILDINGS.length}</small>
      <div
        style={{
          height: 'clamp(245px,40vw,460px)',
          borderRadius: 12,
          overflow: 'hidden',
          background: night ? 'linear-gradient(#141d38, #2b3d5e 55%, #6b7da0)' : 'linear-gradient(#5fa9ea, #8cc7f2 60%, #bfe2f7)',
        }}
        aria-label={labels[focus]}
      >
        <Canvas
          orthographic
          shadows={{ type: THREE.PCFShadowMap }}
          dpr={[1, 1.6]}
          frameloop={visible && !reduced ? 'always' : 'demand'}
          camera={{ near: 0.1, far: 80, position: [8, 10, 18] }}
        >
          <Release />
          <DeepPicture />
          <CourtyardLighting night={night} />
          {night && <pointLight position={[-1.8, 1.28, -0.1]} color="#ffb66a" intensity={5.5} distance={4.5} />}
          <SeaOfClouds night={night} still={reduced} />
          <Bedrock />
          <Suspense fallback={null}>
            <ClanCourtyardModel piece="court" night={night} />
          </Suspense>
          {pieces.map((piece) => (
            <group key={piece} position={plots[piece]}>
              <Suspense fallback={null}>
                <ClanCourtyardModel
                  piece={piece}
                  banner={piece === 'hall' ? { color: clan.color, emblem, print: clan.print } : undefined}
                  color={clan.color}
                  night={night}
                  onPick={() => choose(piece)}
                />
                {piece === 'pond' && <PondSchool motion={!reduced} />}
                {piece === 'onsen' && <BathSteam motion={!reduced} />}
              </Suspense>
            </group>
          ))}
          <ViewCamera focus={focus} />
        </Canvas>
      </div>
    </div>
  );
}
