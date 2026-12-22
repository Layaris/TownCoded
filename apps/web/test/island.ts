import { RULES, type WorldSnapshot } from '@towncoded/shared';

/** A full first ring with every public work: the most crowded an island gets. */
export const world = (id: number) =>
  ({
    island: { id, rings: 0, fair: {}, work: null, completed: ['well', 'notice_board', 'shrine', 'ramen_alley', 'onsen', 'arcade_hall', 'sky_pagoda'] },
    plots: Array.from({ length: RULES.plotsPerIsland }, (_, slot) => ({ slot, home: 4, ownerTag: String(slot) })),
    agents: [],
  }) as unknown as WorldSnapshot;
