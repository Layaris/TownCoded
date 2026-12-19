import { ClanCourtyardModel } from './ClanCourtyardModel';
import type { FurniturePose, HouseStyle } from '@towncoded/shared';
import type { Shutter } from '../components/HomeStudio';
import { Suspense, useEffect, useState, useRef } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { ITEM_BY_ID, type AgentView } from '@towncoded/shared';
import { useTheme } from '../theme';
import { Aquarium } from './Aquarium';
import { GraphicAsset } from './GraphicAsset';
import { RoomFallback } from './PreviewFallback';
import { ExtensionRoom } from './ExtensionRoom';
import { detailedGraphics, graphicAsset } from './graphics';
import { InteriorCamera } from './InteriorCamera';
import { Washitsu } from './Washitsu';
import type { AquariumFish } from '../api';
import { Character } from './Character';
import { decorParts, petParts } from './models';
import { Vox } from './Vox';

// Limit the footprint in both orientations. Share measurements across the plan and visits.
const radii = new Map<string,number>();
function interiorScale(id:string, parts:()=>ReturnType<typeof decorParts>, side:boolean, pet:boolean) {
  let radius=radii.get(id);
  if (!radius) {
    radius=Math.max(1,...parts().flatMap(([x,,z,w,,d])=>[Math.abs(x),Math.abs(z),Math.abs(x+w),Math.abs(z+d)]))/8;
    radii.set(id,radius);
  }
  return Math.min((side?.39:.49)/radius,side?(pet?.75:.61):pet?.9:.75);
}

/** Where the spirit strolls: the free strip in front of the furniture rows. */
const HOME_SPOT = new THREE.Vector3(0, 0, 1.45);
const LOOK = new THREE.Vector3(0, 0, 4);

/**
 * A cosy room drawn from the home's interior slots (2 rows across the floor).
 * With `walk`, it can be turned and zoomed by finger or mouse and the owner's spirit (with its familiars) lives in it.
 */
export function InteriorStage({
  poses = [], inspect, active, onMove, trigger=0, interact, fish = [],
  onFish,
  items,
  slots,
  color = '#d9a066',
  agent = null,
  book = 0, walk = false,
  room = null,
  plan = false, lamp = 'auto', trophy = false, onSlot, shutter,
}: {
  poses?: (FurniturePose | undefined)[];
  inspect?: number;
  trigger?: number;
  interact?:()=>void;
  active?: number;
  onMove?: (x:number,z:number)=>void;
  fish?: AquariumFish[];
  onFish?: (id: string) => void;
  items: { slot: number; item: string }[];
  slots: number;
  color?: string;
  agent?: AgentView | null;
  book?: number; walk?: boolean;
  room?: string | null;
  plan?: boolean;
  lamp?: HouseStyle['lamp'];
  trophy?: boolean;
  onSlot?: (slot: number) => void;
  shutter?: Shutter;
}) {
  const theme = useTheme().theme;
  const night = lamp === 'auto' ? theme === 'dark' && detailedGraphics : lamp === 'moon' || lamp === 'lantern';
  const extension = detailedGraphics && room !== null && graphicAsset(`interni/${room}`) !== undefined;
  const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const cols = Math.max(2, Math.ceil(slots / 2));
  const spot = (slot: number): [number, number, number] => {
    const row = slot % 2;
    const col = Math.floor(slot / 2);
    const x = (poses[slot]?.x ?? 0)/10;
    const z = (poses[slot]?.z ?? 0)/10;
    if (room !== null) return [(col - (cols - 1) / 2) * 1.45 + x, 0.035, (row === 0 ? .13 : .94) + z];
    return [(col - (cols - 1) / 2) * 1.4 + x, 0, (row === 0 ? -0.8 : 0.4) + z];
  };
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!agent) return;
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, [agent]);
  const w = cols * 11.2 + 8;
  // Small homes get a closer camera so the room fills the frame.
  const f = 0.55 + cols * 0.1;
  const originalRoom = (
    <Vox
      model={`room:${cols}`}
      parts={() => [
        [-w / 2, -1, -12, w, 1, 28, color],
        [-w / 2, 0, -12.6, w, 18, 0.6, '#f2e4c8'],
        [-w / 2 - 0.6, 0, -12.6, 0.6, 18, 28.6, '#e8d6b4'],
        [-4, 7, -12.2, 8, 6, 0.3, '#9ad0ec'],
        [-4.4, 6.6, -12.3, 8.8, 0.5, 0.4, '#8a6a4a'],
        [-w / 2 + 2, 0, -11.4, 6, 0.4, 4, '#c2185b'],
        [-5, 0, 9, 10, 0.3, 5, '#b5523b'],
      ]}
    />
  );
  return (
    <GraphicAsset fallback={<RoomFallback fish={fish} onFish={onFish} items={items} />}>
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ fov: 32, position: [5.5 * f, 5 * f, 8 * f] }}
        onCreated={({ camera }) => camera.lookAt(0, 0.4, 0.3)}
      >
        <Suspense fallback={null}>
          {shutter && <RoomShutter shutter={shutter} />}
          {detailedGraphics && <color attach="background" args={[night ? '#344450' : '#cdd2c5']} />}
          <hemisphereLight
            args={
              night ? ['#c4d3f1', '#817b89', 0.9] : detailedGraphics ? ['#fff2dc', '#b2b9b1', 1.5] : ['#fff4e0', '#5f4d7a', 1.1]
            }
          />
          <directionalLight
            position={[3, 6, 4]}
            color={lamp === 'lantern' ? '#ffca93' : night ? '#c1d4f7' : '#ffffff'}
            intensity={night ? 0.86 : detailedGraphics ? 1.7 : 1.4}
            shadow-normalBias={detailedGraphics ? 0.01 : 0}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <pointLight position={[0, 2.2, 0]} intensity={lamp === 'lantern' ? 4.5 : night ? .75 : detailedGraphics ? 1.8 : 6} distance={6} color={lamp === 'moon' ? '#9abfff' : '#ffcf7a'} />
          {detailedGraphics ? (
            <GraphicAsset fallback={originalRoom}>
              {extension && room ? <ExtensionRoom id={room} motion={motion} /> : (
                <Washitsu cols={cols} color={color} hasFish={fish.length > 0} night={night} />
              )}
            </GraphicAsset>
          ) : (
            originalRoom
          )}
          {fish.length > 0 && <Aquarium fish={fish} x={extension ? -.48 : detailedGraphics ? -w / 16 + 0.83 : 0} builtIn={extension && room === 'room_aquarium'} pick={(id) => onFish?.(id)} />}
          {trophy && <group position={[w/16 - .47, .04, 1.28]} scale={.56}>
            <GraphicAsset fallback={null}><ClanCourtyardModel piece="trophy" night={night} /></GraphicAsset>
          </group>}
          {plan && active!=null && onMove && <mesh position={[0,extension?.052:.029,0]} rotation-x={-Math.PI/2}
            onClick={e=>{
              if(e.delta>5)return;
              e.stopPropagation();
              const [x,,z]=spot(active);
              const pose=poses[active];
              onMove((e.point.x-x)*10+(pose?.x??0), (e.point.z-z)*10+(pose?.z??0));
            }}>
            <planeGeometry args={[w/8,3.6]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/>
          </mesh>}
          {plan && Array.from({ length: slots }, (_,n) => {
            const [x,y,z] = spot(n);
            return <mesh key={n} position={[x,y+.045,z]} rotation={[-Math.PI/2,0,0]} onClick={e => { e.stopPropagation(); onSlot?.(n); }}>
              <circleGeometry args={[.52,28]} />
              <meshBasicMaterial color={active===n?"#ffad38":"#46dec5"} transparent opacity={active===n?.75:.36} depthWrite={false}/>
            </mesh>;
          })}
          {inspect!=null && <group position={[0,.38,1.45]}>
            <mesh position-y={-.16}><cylinderGeometry args={[.61,.7,.44,28]}/><meshStandardMaterial color="#426a66"/></mesh>
            <mesh position-y={.09}><cylinderGeometry args={[.65,.65,.10,28]}/><meshStandardMaterial color="#d6a456"/></mesh>
            <mesh position-y={.15}><cylinderGeometry args={[.61,.61,.04,28]}/><meshStandardMaterial color="#ffe4aa"/></mesh>
          </group>}
          {items.map((it) => {
            const pet = ITEM_BY_ID.get(it.item)?.slot === 'pet';
            const parts=() => pet ? petParts(it.item) : decorParts(it.item);
            const viewing=inspect===it.slot;
            const item = (
              <Vox
                key={it.slot}
                model={`${pet ? 'pet' : 'decor'}:${it.item}:in`}
                parts={parts}
                onClick={e => { if (e.delta <= 5) { e.stopPropagation(); if(viewing)interact?.();else onSlot?.(it.slot); } }}
                rotation={[0, (poses[it.slot]?.turn ?? 0)*Math.PI/2,0]}
                position={viewing ? [0,0,0] : spot(it.slot)}
                scale={inspect===it.slot ? 1.15 : interiorScale(it.item,parts,room!==null,pet)}
              />
            );
            return viewing?<Showpiece key={it.slot} id={it.item} pet={pet} trigger={trigger}>{item}</Showpiece>:item;
          })}
          {agent && inspect==null && (
            <group scale={0.8}>
              <Character
                agent={{ ...agent, status: agent.status === 'working' || agent.status === 'sleeping' ? agent.status : 'home' }}
                target={HOME_SPOT}
                lookAt={LOOK}
                wander={{ center: HOME_SPOT, radius: 0.6 }}
                showLabel={false}
                now={now}
              />
            </group>
          )}
          {detailedGraphics || plan ? (
            <InteriorCamera book={book} key={inspect==null?"room":"close"} inspecting={inspect!=null} width={w / 8} walk={walk || inspect!=null} plan={plan} />
          ) : (
            walk && (
              <OrbitControls
                target={[0, 0.5, 0.3]}
                enablePan={false}
                minDistance={3}
                maxDistance={13}
                minPolarAngle={0.25}
                maxPolarAngle={1.35}
                minAzimuthAngle={-0.15}
                maxAzimuthAngle={1.45}
                enableDamping
              />
            )
          )}
        </Suspense>
      </Canvas>
    </GraphicAsset>
  );
}

/** Render on request so normal frames do not need preserveDrawingBuffer. */
function RoomShutter({ shutter }: { shutter: Shutter }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    shutter.current = () => {
      gl.render(scene, camera);
      const source = gl.domElement;
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 960 / Math.max(source.width, source.height));
      canvas.width = Math.round(source.width * scale);
      canvas.height = Math.round(source.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#242139';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg', .85);
    };
    return () => { shutter.current = null; };
  }, [gl,scene,camera,shutter]);
  return null;
}


function Showpiece({id,pet,trigger,children}:{id:string;pet:boolean;trigger:number;children:React.ReactNode}){
  const ref=useRef<THREE.Group>(null);
  const elapsed=useRef(2);
  const lamp=/lantern|arcade/.test(id);
  const calm=useRef(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'));
  const old=useRef(trigger);
  useEffect(()=>{
    if(old.current!==trigger){elapsed.current=0;old.current=trigger;}
  },[trigger]);
  useFrame((_,dt)=>{
    const obj=ref.current;
    if(!obj || elapsed.current>=1)return;
    const t=elapsed.current=Math.min(1,elapsed.current+Math.min(.08,dt)*.9);
    const bounce=calm.current?.matches?0:Math.sin(t*Math.PI);
    obj.position.y=.55+(pet?.19*bounce:0);
    obj.rotation.z=pet?.09*bounce*Math.sin(t*12):id==='wind_chime'?.22*bounce*Math.sin(t*20):0;
    obj.rotation.y=pet||lamp||id==='wind_chime'||calm.current?.matches?0:Math.PI*2*t*t*(3-2*t);
  });
  return <group position={[0,.55,1.45]} ref={ref}>
    {children}
    {lamp && trigger%2===1 && <pointLight color="#ffbf72" intensity={2.4} distance={3} position={[0,.84,.42]}/>}
  </group>;
}
