/**
 * Blackjack cards: one 52-card deck, a card is a number 0-51 (suit = card / 13, rank = card % 13: 0 ace, 1-9 two to
 * ten, 10 jack, 11 queen, 12 king). The server works out totals and winners here and sends the totals; the website
 * draws each card from /assets/carte/<card>.svg and names it with `cardName` in i18n.tsx.
 */
export interface HandValue {
  total: number;
  /** An ace still counts 11. */
  soft: boolean;
  bust: boolean;
  /** 21 with the first two cards. */
  natural: boolean;
}

export function handValue(cards: readonly number[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    const r = c % 13;
    if (r === 0) {
      aces++;
      total += 11;
    } else total += Math.min(10, r + 1);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0, bust: total > 21, natural: cards.length === 2 && total === 21 };
}

/** 1 if hand a wins, -1 if hand b wins, 0 for a tie (two busts are a tie too). */
export function compareHands(a: readonly number[], b: readonly number[]): 1 | 0 | -1 {
  const x = handValue(a);
  const y = handValue(b);
  if (x.bust && y.bust) return 0;
  if (x.bust) return -1;
  if (y.bust) return 1;
  if (x.natural !== y.natural) return x.natural ? 1 : -1;
  return x.total === y.total ? 0 : x.total > y.total ? 1 : -1;
}
