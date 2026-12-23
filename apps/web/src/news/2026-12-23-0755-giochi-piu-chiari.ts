import type { Release } from '../changelog';

export default {
  id: '2026-12-23-giochi-piu-chiari',
  date: '2026-12-23',
  en: {
    title: 'Island games, easier to follow',
    items: [
      'Fishing: when the fish is hooked you see it at once, so you no longer pull twice and lose it. If you pull too early, it tells you.',
      'Lantern run and courses: an arrow shows the next lantern or ring. In the run, R starts again from the beginning.',
      'Tag and the bomb: whoever has it sees where the nearest player is.',
      'King of the hill and hide and seek: a count warns before the hill moves and before the glint that gives away who hides.',
      'Snowballs, petals and leaves: a clear mark when your throw hits someone.',
      'Shrine games: under the stake you read why you cannot bet, and how much is left for today.',
    ],
  },
  it: {
    title: 'Giochi dell’isola più chiari',
    items: [
      'Pesca: quando il pesce è agganciato lo vedi subito, così non tiri due volte e non lo perdi. Se tiri troppo presto, te lo dice.',
      'Corsa delle lanterne e percorsi: una freccia indica la prossima lanterna o il prossimo anello. Nella corsa, con R riparti dall’inizio.',
      'Acchiapparella e bomba: chi ce l’ha vede dov’è il giocatore più vicino.',
      'Re della collina e nascondino: un conto alla rovescia avvisa prima che la collina si sposti e prima del luccichio che tradisce chi è nascosto.',
      'Palle di neve, petali e foglie: un segno chiaro quando il tuo lancio colpisce qualcuno.',
      'Giochi del santuario: sotto la puntata leggi perché non puoi giocare e quanto ti resta per oggi.',
    ],
  },
} satisfies Release;
