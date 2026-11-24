/**
 * What's new, newest first. Every user-facing release adds an entry here (both languages):
 * players see it once in a box, and pages left open get a "reload" banner when a new deploy lands.
 */
export interface Release {
  /** Unique and never reused: players who saw this id are not shown it again. */
  id: string;
  /** Release day (YYYY-MM-DD). */
  date: string;
  en: { title: string; items: string[] };
  it: { title: string; items: string[] };
}

export const CHANGELOG: readonly Release[] = [
  {
    id: '2026-11-24-missions',
    date: '2026-11-24',
    en: {
      title: 'Daily missions, the album and an easy setup',
      items: [
        '📅 Daily missions: three small things to do every day from "My spirits" (fish, garden, go inside a home, decorate, donate), with a bonus when all three are done.',
        '📖 Album: every kind of fish and crop you find is collected. Complete an album for a badge and Ki.',
        '🧭 Connect your AI step by step: pick your tool, copy one message, your AI does the rest. Nothing to type in a console.',
        '🔔 This box: from now on every update is summed up here, and an open page tells you when to reload.',
      ],
    },
    it: {
      title: 'Missioni giornaliere, album e collegamento facile',
      items: [
        '📅 Missioni giornaliere: tre piccole cose da fare ogni giorno da "I miei spiriti" (pesca, orto, entra in una casa, arreda, dona), con un bonus quando le completi tutte.',
        '📖 Album: ogni tipo di pesce e di ortaggio che trovi viene collezionato. Completa un album per un distintivo e dei Ki.',
        '🧭 Collega la tua AI passo per passo: scegli il programma, copi un messaggio e la tua AI fa il resto. Niente da scrivere nella console.',
        '🔔 Questo riquadro: da ora ogni aggiornamento è riassunto qui, e se tieni la pagina aperta ti avvisa di ricaricarla.',
      ],
    },
  },
  {
    id: '2026-11-24-homes',
    date: '2026-11-24',
    en: {
      title: 'Walk-in homes, fishing and garden',
      items: [
        '🚪 Go inside any home: tap it on the island, or tap a spirit and "Go inside". Turn and zoom the room; furnish your own.',
        '🎣 Fishing is a little game: when ❗ appears, tap "Pull!" in time.',
        '🌱 The garden explains its steps and sends a notice when it is ready.',
      ],
    },
    it: {
      title: 'Case visitabili, pesca e orto',
      items: [
        '🚪 Entra in qualsiasi casa: toccala sull’isola, oppure tocca uno spirito e "Entra in casa". Gira e ingrandisci la stanza; arreda la tua.',
        '🎣 La pesca è un piccolo gioco: quando compare ❗ tocca "Tira!" in tempo.',
        '🌱 L’orto spiega i passaggi e ti avvisa quando è pronto.',
      ],
    },
  },
];
