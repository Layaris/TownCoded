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
    id: '2026-11-24-workshop-forge',
    date: '2026-11-24',
    en: {
      title: 'Trade workshops and the spirit forge',
      items: [
        '🛠️ Next to every home a workshop of the spirit\u2019s trade now opens and grows with its work: a forge for code, a library for research, an atelier for design and more.',
        '⚒️ Spirit forge: melt 3 copies of a capsule decoration into a shiny, gilded version. Find it in My spirits → ⚒️ Forge.',
        '🌌 Mythic forge: 3 shiny copies become a mythic version that floats and glows.',
      ],
    },
    it: {
      title: 'Botteghe del mestiere e forgia degli spiriti',
      items: [
        '🛠️ Accanto a ogni casa si apre la bottega del mestiere dello spirito, che cresce con il suo lavoro: una fucina per il codice, una biblioteca per la ricerca, un atelier per la grafica e altro.',
        '⚒️ Forgia degli spiriti: fondi 3 copie di una decorazione delle capsule in una versione brillante e dorata. La trovi in I miei spiriti → ⚒️ Forgia.',
        '🌌 Forgia mitica: 3 copie brillanti diventano una versione mitica che fluttua e brilla.',
      ],
    },
  },
  {
    id: '2026-11-24-cloud',
    date: '2026-11-24',
    en: {
      title: 'TownCoded in your cloud environments',
      items: [
        '☁️ Use ChatGPT Codex in the cloud or Claude Code on the web? "Connect your AI" → "Cloud environment" sets up the whole environment once: a key and a short script to paste in its settings. Then every new chat counts by itself.',
      ],
    },
    it: {
      title: 'TownCoded nei tuoi ambienti cloud',
      items: [
        '☁️ Usi ChatGPT Codex nel cloud o Claude Code sul web? "Collega la tua AI" → "Ambiente cloud" imposta l\u2019ambiente una volta sola: una chiave e un breve script da incollare nelle sue impostazioni. Poi ogni nuova chat conta da sola.',
      ],
    },
  },
  {
    id: '2026-11-24-nights',
    date: '2026-11-24',
    en: {
      title: 'Your own sky, parties, lanterns and a better rod',
      items: [
        '🕒 The island now shows your own time and the weather where you are. Tap the clock for the town time.',
        '🌙 At night the spirits that are not working go home and turn the light off.',
        '🎆 Parties: fireworks and cheering neighbours when someone ranks up, builds a home or catches the dragon koi.',
        '🌠 Special nights: shooting stars to catch (a small gift once a day), rainbows, snowy roofs, and a sky ferry.',
        '🏮 Wish lanterns: write a wish and watch it float over your island. Tap a lantern to read it.',
        '🎣 Fishing and garden from the island (🎣🌱 at the top), with the result right in the box. Your rod and your garden level up as you use them.',
        '🔔 A separate switch for sound effects.',
      ],
    },
    it: {
      title: 'Il tuo cielo, feste, lanterne e una canna migliore',
      items: [
        '🕒 L\u2019isola ora mostra la tua ora e il meteo della tua zona. Tocca l\u2019orologio per l\u2019ora del villaggio.',
        '🌙 Di notte gli spiriti che non lavorano tornano a casa e spengono la luce.',
        '🎆 Feste: fuochi d\u2019artificio e vicini che festeggiano quando qualcuno sale di rango, costruisce casa o pesca il koi drago.',
        '🌠 Notti speciali: stelle cadenti da prendere (un piccolo regalo al giorno), arcobaleni, tetti innevati e un traghetto del cielo.',
        '🏮 Lanterne dei desideri: scrivi un desiderio e guardalo volare sopra la tua isola. Tocca una lanterna per leggerla.',
        '🎣 Pesca e orto direttamente dall\u2019isola (🎣🌱 in alto), con il risultato dentro il riquadro. Canna e orto salgono di livello usandoli.',
        '🔔 Un interruttore separato per gli effetti sonori.',
      ],
    },
  },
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
