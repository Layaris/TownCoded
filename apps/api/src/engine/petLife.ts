import { ITEM_BY_ID, PET_CHARMS, RULES, charmLevel, petTrait, type PetCharm, type PetStory } from '@towncoded/shared';
import { dayKey } from './util.js';
import { EngineCoast } from './coast.js';
import { fail, type AgentRow } from './types.js';

type PetRow = { id: number; item: string; acquired_at: number; story: string | null };
type History = Pick<PetStory, 'bond' | 'charm' | 'trips' | 'journal'> & { owner: number; since: number; careDay: string };

export abstract class EnginePetLife extends EngineCoast {
  private history(row: PetRow, owner: number): History {
    const data = row.story ? JSON.parse(row.story) as History : null;
    // A trade, gift or swap starts a fresh relationship even if a previous owner buys it back.
    if (data?.owner === owner && data.since === row.acquired_at) return data;
    return { owner, since: row.acquired_at, bond: 0, charm: 'none', trips: 0, journal: [], careDay: '' };
  }

  protected petLook(row: PetRow, owner: number) {
    const { bond, charm } = this.history(row, owner);
    return { trait: petTrait(row.id), charm, bond };
  }

  protected petStory(row: PetRow, owner: number, day: string): PetStory {
    const { careDay, bond, charm, trips, journal } = this.history(row, owner);
    return { bond, charm, trips, journal, trait: petTrait(row.id), cared: careDay === day,
      age: Math.max(0, Math.floor((this.now() - row.acquired_at) / 86_400_000)) };
  }

  /** Pets at home and not for sale: how many there are, and how many still want to play today. */
  protected petsHome(owner: number, day: string): { all: number; home: number; play: number } {
    const rows = this.all<PetRow & { busy: number }>(
      `SELECT i.id, i.item, i.acquired_at, i.story, (i.listed = 1 OR e.inventory_id IS NOT NULL) AS busy
         FROM inventory i LEFT JOIN expeditions e ON e.inventory_id = i.id WHERE i.owner_id = ?`, owner,
    ).filter((r) => ITEM_BY_ID.get(r.item)?.slot === 'pet');
    const home = rows.filter((r) => !r.busy);
    return { all: rows.length, home: home.length, play: home.filter((r) => this.history(r, owner).careDay !== day).length };
  }

  private remember(id: number, story: History) {
    story.journal.length = Math.min(story.journal.length, RULES.petJournalSize);
    this.run('UPDATE inventory SET story = ? WHERE id = ? AND owner_id = ?', JSON.stringify(story), id, story.owner);
  }

  protected returnedPet(owner: number, id: number, destination: string, find: string | null) {
    const row = this.get<PetRow>('SELECT id, item, acquired_at, story FROM inventory WHERE id = ? AND owner_id = ?', id, owner);
    if (!row) return;
    const story = this.history(row, owner);
    story.trips++;
    story.bond++;
    story.journal.unshift({ at: this.now(), kind: 'trip', destination, find });
    this.remember(id, story);
  }

  petCare(agent: AgentRow, inventory: unknown, charm: unknown) {
    return this.tx(() => {
      const a = this.claimedAgent(agent);
      const owner = a.owner_id!;
      const id = Number(String(inventory).replace(/^inv_/, ''));
      if (!Number.isSafeInteger(id) || id <= 0) fail(404, 'pet_not_found', 'No such pet.');
      const row = this.get<PetRow & { listed: number; away: number }>(
        `SELECT i.id, i.item, i.acquired_at, i.story, i.listed, (e.inventory_id IS NOT NULL) AS away
         FROM inventory i LEFT JOIN expeditions e ON e.inventory_id = i.id WHERE i.id = ? AND i.owner_id = ?`, id, owner);
      if (!row || ITEM_BY_ID.get(row.item)?.slot !== 'pet') fail(404, 'pet_not_found', 'No such pet.');
      if (row.listed || row.away) fail(409, 'pet_busy', 'This pet is listed or away.');
      const story = this.history(row, owner);
      if (charm != null) {
        const key = charm as PetCharm;
        if (!PET_CHARMS.includes(key) || story.bond < charmLevel(key)) fail(409, 'charm_locked', 'This charm is locked.');
        story.charm = key;
      } else {
        const day = dayKey(this.now(), this.tz);
        if (story.careDay === day) fail(409, 'pet_cared', 'You already played together today.');
        story.careDay = day;
        story.bond += this.surprise('pets');
        story.journal.unshift({ at: this.now(), kind: 'care' });
      }
      this.remember(id, story);
      this.markDirty(this.islandOfAgent(a));
      return { ok: true, bond: story.bond, charm: story.charm };
    });
  }
}
