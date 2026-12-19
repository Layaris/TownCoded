import { bendsOf, traceSpark, trackOf, stitchOf, type Bends, type Exhibit, type Stitch } from '@towncoded/shared';
import { RULES, arrangeRoom, fitsPlan, HOME_ROOMS, type FurniturePose, BASIC_STYLE, LAMPS, PAINTS, ZEN, type HouseStyle, type StudioView } from '@towncoded/shared';
import { EnginePetLife } from './petLife.js';
import { fail, type AgentRow } from './types.js';

type Piece = { id: number; item: string; acquired_at: number; inside: number | null; away: number; listed: number };
type Layout = { style: HouseStyle; pieces: Pick<Piece,'id' | 'item' | 'inside' | 'acquired_at'>[] };
type Studio = {
  stitch?: Stitch;
  circuit?: { board: Exhibit; original: Bends; reply?: Bends };
  gold?: boolean; style: HouseStyle; layouts: Record<string, Layout> };

export abstract class EngineStudio extends EnginePetLife {
  protected abstract interiorSlots(owner: number | null): number;
  protected abstract slotFits(owner: number | null, slot: number): boolean;

  protected studio(owner: number): Studio {
    const row = this.get<{ studio: string | null }>('SELECT studio FROM owners WHERE id = ?', owner);
    return row?.studio ? JSON.parse(row.studio) as Studio : { style: { ...BASIC_STYLE }, layouts: {} };
  }

  protected studioView(owner: number): StudioView {
    const { style, layouts, gold, circuit, stitch } = this.studio(owner);
    const win = this.get<{ at: number | null }>(`SELECT MIN(b.at) AS at FROM agents a JOIN badges b ON b.agent_id = a.id
      WHERE a.owner_id = ? AND b.badge = 'clan_trophy'`, owner);
    return { style, stitch, exhibit: circuit?.board, gold: !!gold, saved: Object.keys(layouts).map(Number), trophy: win?.at ?? null };
  }

  /** Room-only data. No island broadcast or version write. Never store a visitor's identity.
   * A single record replaces the previous best. Reject stale challenges, even after a repost. */
  circuitAction(agent: AgentRow, step: 'publish' | 'takeDown' | 'challenge' | 'replay', target: unknown, raw: unknown) {
    return this.storage.transactionSync(() => {
      const actor = this.claimedAgent(agent).owner_id!;
      const owner = step === 'challenge' ? this.get<{owner_id: number}>(
        'SELECT owner_id FROM agents WHERE handle=? AND merged_into IS NULL', String(target),
      )?.owner_id : actor;
      if (!owner || (step === 'challenge' && owner === actor)) fail(403, 'bad_visit', 'Visit another home.');
      const data = this.studio(owner);
      const v = raw as { id?: unknown; track?: unknown; bends?: unknown } | null;
      const previous = data.circuit;
      if (step === 'replay') return { reply: previous?.reply ?? previous?.original ?? null, board: previous?.board };
      if ((v?.id ?? null) !== (previous?.board.id ?? null)) fail(409, 'changed_track', 'The exhibit has changed.');
      if (step === 'takeDown') {
        if (!previous) return { board: null };
        delete data.circuit;
      } else {
        const track = trackOf(step === 'publish' ? v?.track : previous?.board);
        const bends = track && bendsOf(track, v?.bends);
        if (!track || !bends) fail(400, 'bad_track', 'Check the board.');
        const result = traceSpark(track, bends);
        if (!result.won) fail(409, 'unlit', 'Ring all bells in order.');
        const path: Bends = {};
        for (const cell of result.path) if (bends[cell]) path[cell] = bends[cell]!;
        const score = Object.keys(path).length;
        if (step === 'publish') {
          data.circuit = { board: { ...track, id: crypto.randomUUID(), best: score }, original: path };
        } else {
          if (!previous) fail(409, 'changed_track', 'Missing board.');
          if (score > previous.board.best || (score === previous.board.best &&
              (previous.reply || JSON.stringify(path) === JSON.stringify(previous.original))))
            return { board: previous.board, saved: false };
          previous.board.best = score;
          previous.reply = path;
        }
      }
      this.run('UPDATE owners SET studio = ? WHERE id = ?', JSON.stringify(data), owner);
      return { board: data.circuit?.board ?? null, saved: true };
    });
  }

  studioAction(agent: AgentRow, step: unknown, index: unknown, option: unknown, value: unknown, price?: unknown) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const owner = a.owner_id!;
      const data = this.studio(owner);
      if (step === 'stitch') {
        const pattern = stitchOf(value);
        if (value === null) delete data.stitch;
        else if (pattern) data.stitch = pattern;
        else fail(400, 'bad_style', 'Choose a thread and a stitch.');
      } else if (step === 'place' || step === 'arrange') {
        if (typeof index !== 'number' || !Number.isSafeInteger(index) || !this.slotFits(owner,index))
          fail(400,'bad_layout','Choose a room slot.');
        const room = HOME_ROOMS.find(r => index >= r.firstSlot && index < r.firstSlot + r.slots);
        const p = value as FurniturePose;
        const poses = data.style.poses ?? {};
        const first = room?.firstSlot ?? 0;
        const count = room?.slots ?? this.interiorSlots(owner);
        if (step === 'arrange') {
          // Includes pets that will be visible again when they return from an expedition.
          const occupied = new Set(this.all<{ inside: number }>(
            'SELECT inside FROM inventory WHERE owner_id=? AND inside IS NOT NULL', owner,
          ).map(row => row.inside));
          const next = arrangeRoom(poses, first, count, index, p, occupied);
          if (!next) fail(409, 'furniture_collision', 'Keep the aisle and other pieces clear.');
          data.style.poses = next;
        } else {
          // Old clients still send the grid command. Check against displaced anchors too.
          if (!fitsPlan(poses,first,count,index,p) ||
              !arrangeRoom(poses,first,count,index,p,new Set(Array.from({length: Math.max(count,4)},(_,i)=>first+i))))
            fail(409,'furniture_collision','Keep the aisle and other places clear.');
          data.style.poses = { ...poses, [index]: {x:p.x,z:p.z,turn:p.turn} };
        }
      } else if (step === 'style') {
        if (typeof value !== 'string') fail(400, 'bad_style', 'Choose a home style.');
        if (option === 'paint' && value === 'gold' && !data.gold) {
          if (this.meta('frozen') === '1') fail(503, 'economy_frozen', 'The economy is paused for maintenance.');
          if (price !== RULES.goldFacade) fail(409, 'price_changed', 'Confirm the gold leaf price first.');
          this.transfer('facade', `agent:${a.id}`, 'burn', RULES.goldFacade, 'gold leaf');
          data.gold = true;
        }
        if (option === 'paint' && Object.hasOwn(PAINTS, value)) data.style.paint = value as HouseStyle['paint'];
        else if (option === 'lamp' && LAMPS.some(id => id === value)) data.style.lamp = value as HouseStyle['lamp'];
        else if (option === 'zen' && ZEN.some(id => id === value)) data.style.zen = value as HouseStyle['zen'];
        else fail(400, 'bad_style', 'Choose a home style.');
      } else {
        if (index !== 1 && index !== 2) fail(400, 'bad_layout', 'Choose layout 1 or 2.');
        const pieces = this.all<Piece>(
          `SELECT i.id, i.item, i.acquired_at, i.inside, i.listed, (e.inventory_id IS NOT NULL) AS away
           FROM inventory i LEFT JOIN expeditions e ON e.inventory_id = i.id WHERE i.owner_id = ?`, owner);
        if (step === 'save') {
          data.layouts[index] = { style: data.style, pieces: pieces.filter(p => p.inside != null)
            .map(({ id, item, acquired_at, inside }) => ({ id, item, acquired_at, inside })) };
        } else if (step === 'restore') {
          const layout = data.layouts[index];
          if (!layout) fail(409, 'empty_layout', 'Save a layout first.');
          // Validate the whole plan before touching any slot. Never recall a pet or move listed goods.
          const byId = new Map(pieces.map(i => [i.id, i]));
          const valid = layout.pieces.every(p => {
            const row = byId.get(p.id);
            return row && row.item === p.item && row.acquired_at === p.acquired_at && !row.away && !row.listed &&
              p.inside != null && this.slotFits(owner, p.inside);
          });
          if (!valid || pieces.some(p => p.inside != null && (p.away || p.listed))) fail(409, 'layout_unavailable', 'A piece is missing, on sale or away.');
          this.run('UPDATE inventory SET inside = NULL WHERE owner_id = ? AND inside IS NOT NULL', owner);
          for (const p of layout.pieces) this.run('UPDATE inventory SET inside = ?, spot = NULL WHERE id = ? AND owner_id = ?', p.inside, p.id, owner);
          data.style = { ...layout.style };
        } else fail(400, 'bad_step', 'Choose style, save or restore.');
      }
      this.run('UPDATE owners SET studio = ? WHERE id = ?', JSON.stringify(data), owner);
      this.markDirty(this.islandOfAgent(a));
      return { ok: true, style: data.style };
    });
  }
}
