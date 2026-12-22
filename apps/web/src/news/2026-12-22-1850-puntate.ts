import type { Release } from '../changelog';

export default {
  id: '2026-12-22-duel-bets',
  date: '2026-12-22',
  en: {
    title: 'Bet on the duels of the others',
    items: [
      'When two players on your island are about to fight, a card asks you who wins: choose how many Ki and on whom, before the first round.',
      'Whoever guesses shares the Ki of who did not. If nobody bet on the other one, or it is a draw, everything comes back.',
    ],
  },
  it: {
    title: 'Punta sui duelli degli altri',
    items: [
      'Quando due giocatori della tua isola stanno per combattere, una scheda ti chiede chi vince: scegli quanti Ki e su chi, prima del primo round.',
      'Chi indovina si divide i Ki di chi ha sbagliato. Se nessuno ha puntato sull’altro, o finisce in pareggio, torna tutto indietro.',
    ],
  },
} satisfies Release;
