import type { Release } from '../changelog';

export default {
  id: '2026-12-22-duel-stakes',
  date: '2026-12-22',
  en: {
    title: 'Duels with Ki at stake',
    items: [
      'Challenging another player you can now put Ki on the duel. They see the sum before they accept, and you both put the same.',
      'The winner takes it all, a draw gives everything back. As in the shrine games, a small part goes to the island and there is a limit for each day.',
      'Without Ki nothing changes: a friendly duel is still one press away.',
    ],
  },
  it: {
    title: 'Duelli con i Ki in palio',
    items: [
      'Quando sfidi un altro giocatore adesso puoi mettere Ki in palio. L’altro vede la somma prima di accettare, e mettete la stessa cifra.',
      'Chi vince prende tutto, in pareggio torna tutto indietro. Come nei giochi del santuario, una piccola parte va all’isola e c’è un limite al giorno.',
      'Senza Ki non cambia niente: il duello tra amici resta a un tasto di distanza.',
    ],
  },
} satisfies Release;
