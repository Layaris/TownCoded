import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { Craft } from './Craft';
import { fairLevel, LANTERN_PALETTES, type FairView, type Host } from '@towncoded/shared';
import { MEMORY_STONE, FAIR_Z, polar } from './layout';
import { useReducedMotion } from './useReducedMotion';

// One indexed batch per material, even with a full square. All dimensions in island tiles.
const wood = '#824637',
  dark = '#402b3c',
  gold = '#ffbb51',
  cream = '#fff2ce';
const fur: Record<Host, string> = { suzu: '#ffeadb', ren: '#ef8048', nami: '#928cae', kumo: '#a0614c' };
export const seats = [polar(-60, 6.35), polar(31, 6.35)];
function buildFair(host: Host, palette: FairView['palette'], level: number, monuments: number, accent: string, trade:string, island:number) {
  const shop = new Craft(),
    light = new Craft();
  const colors = LANTERN_PALETTES[palette];
  const lantern = (x: number, y: number, z: number, i: number) => {
    shop.post(dark, x, y, z, 0.082, 0.36);
    light.bead(colors[i % 3]!, x, y, z, 0.135, 0.162, 0.135);
    shop.post(gold, x, y - 0.23, z, 0.021, 0.1);
  };
  // A striped yatai with lacquered trays, three skewers of dango and a noren.
  const z = FAIR_Z;
  shop.beam(wood, 0, 0.32, z, 1.94, 0.64, 0.98);
  shop.beam(dark, 0, 0.66, z, 2.12, 0.12, 1.16);
  shop.beam(gold, 0, 0.59, z + 0.5, 1.98, 0.038, 0.045);
  for (let i = -3; i <= 3; i++) {
    const c = i % 2 === 0 ? colors[0] : cream;
    for (const side of [-1, 1]) {
      const panel = new T.BoxGeometry(0.31, 0.064, 0.78).rotateX(side * 0.34);
      shop.add(panel, c, i * 0.31, 2.065, z + side * 0.356);
    }
    shop.beam(gold, i * 0.31, 1.92, z + 0.684, 0.308, 0.025, 0.088);
    shop.beam(c, i * 0.31, 1.83, z + 0.66, 0.3, 0.25, 0.065);
    shop.bead(c, i * 0.31, 1.71, z + 0.66, 0.15, 0.08, 0.035);
    shop.beam(i % 2 === 0 ? '#784637' : '#613a37', i * 0.27, 0.31, z + 0.51, 0.266, 0.48, 0.035);
    shop.beam(colors[0], i * 0.27, 0.48, z + 0.539, 0.261, 0.06, 0.016);
    shop.bead(gold, i * 0.27, 0.105, z + 0.537, 0.015);
    shop.beam(gold, i * 0.31, 1.753, z + 0.7, 0.048, 0.048, 0.015, 0, 0.785);
  }
  shop.beam(dark, 0, 2.21, z, 2.3, 0.088, 0.146);
  shop.beam(gold, 0, 2.26, z, 2.26, 0.026, 0.09);
  // Lacquer seal and five inlaid petals.
  shop.post(wood, -0.66, 0.785, z + 0.4, 0.121, 0.162);
  shop.post(cream, -0.66, 0.864, z + 0.4, 0.128, 0.028);
  shop.post('#629650', -0.66, 0.883, z + 0.4, 0.099, 0.012);
  shop.beam(dark, 0, 0.306, z + 0.558, 0.448, 0.448, 0.04, 0, 0.785);
  for (let k = 0; k < 5; k++) {
    const a = k * Math.PI * 0.4;
    shop.bead(colors[2], -0.114 * Math.sin(a), 0.31 + 0.114 * Math.cos(a), z + 0.589, 0.052, 0.09, 0.022, a);
  }
  shop.bead(gold, 0, 0.31, z + 0.611, 0.047);
  for (const side of [-1, 1]) {
    shop.beam(wood, 0.958 * side, 0.32, z + 0.533, 0.073, 0.61, 0.092);
    shop.beam(gold, 0.958 * side, 0.57, z + 0.539, 0.078, 0.09, 0.1);
    shop.post(dark, side * 0.854, 0.084, z + 0.43, 0.089, 0.168);
  }
  for (const s of [-1, 1]) {
    shop.post(wood, s * 0.87, 1.23, z - 0.27, 0.056, 1.45);
    lantern(s * 0.89, 1.38, z + 0.52, s + 1);
    shop.beam(gold, s * 0.87, 0.78, z + 0.4, 0.32, 0.095, 0.25);
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.35 + i * 0.14;
    shop.post(wood, x, 0.89, z + 0.4, 0.012, 0.37);
    ['#94bc68', cream, '#ff9988'].forEach((c, k) => shop.bead(c, x, 0.79 + 0.115 * k, z + 0.4, 0.062));
  }
  // Four distinct hosts. Ear silhouettes stay below the eaves.
  const coat = fur[host];
  shop.bead('#275963', 0, 0.81, z, 0.29, 0.32, 0.24);
  for (const s of [-1, 1]) shop.beam(cream, 0.083 * s, 0.904, z + 0.229, 0.043, 0.202, 0.033, 0, -s * 0.86);
  shop.beam(accent, 0, 0.78, z + 0.237, 0.39, 0.053, 0.034);
  shop.bead(coat, 0, 1.16, z, 0.35, 0.3, 0.285);
  for (const s of [-1, 1]) {
    if (host === 'suzu') shop.bead(coat, s * 0.144, 1.51, z, 0.085, 0.23, 0.07, -s * 0.21);
    else if (host === 'kumo') shop.bead(coat, s * 0.252, 1.38, z, 0.114);
    else shop.add(new T.ConeGeometry(0.138, 0.29, 6), coat, s * 0.228, 1.43, z, 0, -s * 0.28);
    if (host === 'ren' || host === 'nami') {
      shop.add(new T.ConeGeometry(0.067, 0.183, 5), host === 'ren' ? dark : '#eaa092', s * 0.241, 1.436, z + 0.075, 0, -s * 0.28);
      shop.bead(cream, s * 0.157, 1.067, z + 0.211, 0.125, 0.079, 0.033, s * 0.29);
    } else if (host === 'suzu') shop.bead('#fbafa8', s * 0.15, 1.54, z + 0.056, 0.041, 0.152, 0.019, -s * 0.21);
    else shop.bead('#e69581', s * 0.25, 1.39, z + 0.068, 0.059);
    shop.bead('#f6a29c', s * 0.218, 1.105, z + 0.215, 0.059, 0.032, 0.022);
    shop.bead(dark, s * 0.132, 1.19, z + 0.267, 0.043, 0.052, 0.034);
    shop.bead(cream, s * 0.121, 1.206, z + 0.299, 0.013);
    shop.bead(coat, s * 0.25, 0.795, z + 0.255, 0.08);
  }
  shop.bead(cream, 0, 1.08, z + 0.261, 0.125, 0.077, 0.045);
  shop.bead(dark, 0, 1.116, z + 0.307, 0.035, 0.022, 0.018);
  shop.bead(gold, 0, 0.854, z + 0.24, 0.048);
  // Tiered votive lanterns at the tree, and a garland extended at each milestone.
  for (let i = 0; i < level * 3; i++) {
    const a = (2 * Math.PI * i) / (level * 3);
    lantern(Math.sin(a) * 1.69, 2.77 + 0.18 * Math.sin(a * 3), Math.cos(a) * 1.69, i);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i <= level; i++) {
      const a = (i + 1) * 0.25 * s,
        x = 6.42 * Math.sin(a),
        v = 6.42 * Math.cos(a);
      shop.post(wood, x, 1.04, v, 0.043, 2.08);
      shop.post(gold, x, 2.1, v, 0.067, 0.09);
      lantern(x, 1.81, v, i);
      if (i === 0) continue;
      for (let k = 1; k < 5; k++) {
        const b = a - 0.05 * k * s;
        const y = 1.96 - 0.16 * Math.sin((k * Math.PI) / 5);
        shop.beam(dark, 6.42 * Math.sin(b), y, 6.42 * Math.cos(b), 0.38, 0.026, 0.025, b);
        shop.beam(colors[k % 3]!, 6.42 * Math.sin(b), y - 0.12, 6.42 * Math.cos(b), 0.18, 0.2, 0.036, b);
      }
    }
  }
  for (const p of seats) {
    const beam = (x: number, y: number, d: number, w: number, h: number, l: number, c: string) =>
      shop.beam(
        c,
        p.x + x * Math.cos(p.ry) + d * Math.sin(p.ry),
        y,
        p.z - x * Math.sin(p.ry) + d * Math.cos(p.ry),
        w,
        h,
        l,
        p.ry,
      );
    for (const s of [-1, 1]) beam(0.72 * s, 0.18, 0, 0.127, 0.36, 0.42, dark);
    beam(0, 0.38, 0, 1.97, 0.095, 0.55, wood);
    beam(0, 0.45, 0, 1.69, 0.068, 0.46, accent);
    beam(0, 0.655, -0.25, 1.94, 0.36, 0.07, wood);
    beam(0, 0.84, -0.25, 2, 0.035, 0.09, gold);
  }
  if (monuments) {
    const { x, z: v } = MEMORY_STONE;
    shop.post('#596179', x, 0.14, v, 0.44, 0.28, 0.54);
    shop.post('#9baba7', x, 0.62, v, 0.28, 0.82, 0.35);
    shop.post(dark, x, 1.06, v, 0.45, 0.105);
    for (let i = 0; i < Math.min(9, monuments); i++) shop.post(gold, x, 0.31 + i * 0.082, v, 0.356 - i * 0.007, 0.021);
    // A pierced bronze disc. One seal per trade, readable from either side of the stele.
    const seals:Record<string,string[]>={
      code:['01010','10001','01010'],
      research:['01110','11011','01110','00001'],
      data:['00001','00101','10101','10101'],
      design:['00100','01110','11011','01110','00100'],
      ops:['01110','10101','10101','01110'],
      writing:['00111','01110','01100','10000','01111'],
      other:['00100','01110','11111','00100','01110'],
    };
    shop.add(new T.TorusGeometry(.41,.045,6,24),gold,x,1.55,v);
    shop.add(new T.CylinderGeometry(.384,.384,.07,24).rotateX(Math.PI/2),dark,x,1.55,v);
    const pattern=seals[trade]??seals.other!;
    pattern.forEach((row,i)=>[...row].forEach((cell,j)=>{
      if(cell==='1')light.beam(accent,x+(2-j)*.097,1.55+((pattern.length-1)*.5-i)*.097,v,.084,.084,.09);
    }));
    for(let i=0;i<monuments;i++){
      const a=2*Math.PI*i/monuments;
      shop.bead(cream,x+.42*Math.sin(a),1.55+.42*Math.cos(a),v,.046);
    }
    for(const side of [-1,1]){
      const height=1.24+(island ?? 0)%3*.19;
      shop.post(wood,x+side*.64,height/2,v,.033,height);
      shop.bead(gold,x+side*.64,height,v,.051);
      shop.beam(accent,x+side*.78,height-.36,v,.23,.67,.037);
      shop.beam(dark,x+side*.78,height-.36,v,.117,.117,.046,0,Math.PI/4);
    }
  }
  return [shop.finish(), light.finish()] as const;
}

export function VillageFair({ fair, works, night, accent,trade }: {trade:string; fair: FairView; works: number; night: number; accent: string }) {
  const level = fairLevel(fair.points);
  const [craft, glow] = useMemo(
    () => buildFair(fair.host, fair.palette, level, works, accent,trade,fair.island),
    [fair.host, fair.palette, level, works, accent,trade,fair.island],
  );
  useEffect(
    () => () => {
      craft.dispose();
      glow.dispose();
    },
    [craft, glow],
  );
  const motion = useRef<T.MeshBasicMaterial>(null);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    if (motion.current && !still) motion.current.color.setScalar(1 + night * (0.62 + 0.14 * Math.sin(clock.elapsedTime * 1.8)));
  });
  return (
    <group>
      <mesh castShadow receiveShadow>
        <primitive object={craft} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.83} />
      </mesh>
      <mesh>
        <primitive object={glow} attach="geometry" />
        <meshBasicMaterial ref={motion} vertexColors toneMapped={false} />
      </mesh>
    </group>
  );
}
