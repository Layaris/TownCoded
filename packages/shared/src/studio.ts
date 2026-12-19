export const PAINTS = { original: '', plum: '#af6787', indigo: '#496ba4', bamboo: '#5e9474', amber: '#d99642', vermilion: '#c75144', gold: '#ffd66b' };
export const LAMPS = ['auto','daylight','lantern','moon'] as const;
export const ZEN = ['off','waves','circles','stream'] as const;
export type HouseStyle = { poses?: Record<number,FurniturePose>; paint: keyof typeof PAINTS; lamp: (typeof LAMPS)[number]; zen: (typeof ZEN)[number] };
export const BASIC_STYLE: HouseStyle = { paint: 'original', lamp: 'auto', zen: 'off' };
export type StudioView = { gold: boolean; style: HouseStyle; saved: number[]; trophy: number | null };

/** Adjustments belong to a place, so replacements cannot silently occupy a neighbour's position.
 * Units are tenths of a tile. Reserve empty slots too (including pets away on expeditions). */
export interface FurniturePose { x:number; z:number; turn:number }
export const HOME_POSE: FurniturePose = {x:0,z:0,turn:0};
export function fitsPlan(poses:Record<number,FurniturePose>,first:number,count:number,slot:number,pose:FurniturePose) {
  if (!pose || ![pose.x,pose.z,pose.turn,slot].every(Number.isSafeInteger) || slot<first || slot>=first+count ||
    pose.turn<0 || pose.turn>3 || Math.abs(pose.x)>10 || Math.abs(pose.z)>9) return false;
  const depth = first ? 8 : 12;
  const col = Math.floor((slot-first)/2);
  const x = col*14+pose.x;
  const z = ((slot-first)%2)*depth+pose.z;
  // Keep the front aisle open. The smaller rear rooms have less space between rows.
  // Future extensions add another column 14 units away. Its first place must still fit.
  const end = first ? (Math.max(2,Math.ceil(count/2))-1)*14+5 : (Math.ceil(count/2)-1)*14+4;
  if(x < -5 || x > end || z < -3 || z > depth+1) return false;
  for(let i=0;i<count;i++){
    if(first+i===slot) continue;
    const p=poses[first+i] ?? HOME_POSE;
    if(Math.abs(Math.floor(i/2)*14+p.x-x)<10 && Math.abs((i%2)*depth+p.z-z)<Math.min(depth,10)) return false;
  }
  return true;
}
