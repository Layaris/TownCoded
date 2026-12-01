import { ALBUM_BY_ID } from '@towncoded/shared';
import type { Lang, useLang } from '../i18n';

type GameStrings = ReturnType<typeof useLang>['t']['games'];
type SpendStrings = ReturnType<typeof useLang>['t']['spend'];

export const CARP_ICON: Record<string, string> = { aka: '🔴', ki: '🟡', ao: '🔵', shiro: '⚪', kuro: '⚫' };
export const RPS_ICON: Record<string, string> = { rock: '✊', paper: '✋', scissors: '✌️' };

export const showMoves = (game: string, shown: string) => {
  const [x, y] = shown.split('-');
  return game === 'rps' ? `${RPS_ICON[x ?? ''] ?? x} – ${RPS_ICON[y ?? ''] ?? y}` : `🎲 ${x} – ${y}`;
};

/** A bet settled away from the player's click (see the engine's gameOutcomes): shown once as a popup. */
export interface Outcome {
  key: string;
  kind: string;
  at: number;
  handle?: string;
  game?: string;
  rival?: string;
  status?: string;
  result?: string;
  shown?: string;
  stake: number;
  ki: number;
  pick?: string;
  winner?: string;
  tickets?: number;
}

const SEEN_KEY = 'tc-game-outcomes-seen';
export const seenOutcomes = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};
export const markSeen = (keys: string[]) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...keys, ...seenOutcomes()])].slice(0, 300)));
  } catch {
    // Private mode: the popup may come back on the next visit, which is harmless.
  }
};

/** One line that says how a bet ended. */
export function outcomeText(o: Outcome, x: GameStrings, lang: Lang, sp: SpendStrings): string {
  const game = x.duelGames[o.game ?? ''] ?? o.game ?? '';
  switch (o.kind) {
    case 'duel':
      if (o.status === 'declined') return x.outDuelDeclined(o.rival ?? '', game, o.ki);
      if (o.status === 'expired') return x.outDuelExpired(o.rival ?? '', game, o.ki);
      return `⚔️ ${x.duelResult(o.result ?? '', showMoves(o.game ?? '', o.shown ?? ''), o.ki, o.rival ?? '')}`;
    case 'race': {
      const carp = `${CARP_ICON[o.winner ?? ''] ?? ''} ${x.carps[o.winner ?? ''] ?? o.winner ?? ''}`;
      return o.ki > 0 ? x.outRaceWon(carp, o.ki) : x.outRaceLost(carp, o.stake);
    }
    case 'bj':
      if (o.status !== 'done') return sp.outBjClosed(o.rival ?? '', o.ki);
      return sp.outBj(o.rival ?? '', o.result ?? '', (o.shown ?? '').replace('-', ' – '), o.ki);
    case 'lottery':
      return o.ki > 0 ? x.outLotteryWon(o.ki) : x.outLotteryLost(o.tickets ?? 1);
    default: {
      if (o.game === 'crate') {
        const f = ALBUM_BY_ID.get(o.pick ?? '');
        return x.outAiCrate(f ? `${f.icon} ${f.name[lang]}` : (o.pick ?? ''));
      }
      return x.outAi(x.gameNames[o.game ?? ''] ?? game, o.stake, o.ki);
    }
  }
}
