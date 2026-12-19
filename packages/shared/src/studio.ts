export const PAINTS = { original: '', plum: '#af6787', indigo: '#496ba4', bamboo: '#5e9474', amber: '#d99642', vermilion: '#c75144', gold: '#ffd66b' };
export const LAMPS = ['auto','daylight','lantern','moon'] as const;
export const ZEN = ['off','waves','circles','stream'] as const;
export type HouseStyle = { paint: keyof typeof PAINTS; lamp: (typeof LAMPS)[number]; zen: (typeof ZEN)[number] };
export const BASIC_STYLE: HouseStyle = { paint: 'original', lamp: 'auto', zen: 'off' };
export type StudioView = { gold: boolean; style: HouseStyle; saved: number[]; trophy: number | null };
