/** Who has a bow in hand: `yaw` from the way it rides, `draw` from 0 to 1. Read by the character while it is drawn. */
export interface Archer { yaw: number; pitch: number; draw: number }
export const archers = new Map<string, Archer>();
