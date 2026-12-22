/**
 * What's new, newest first. Every user-facing release adds an entry (both languages), as a new file in news/ (see news/README.md), so
 * that works going on together never touch the same lines. The entries below are the ones from before 2026-12-22 evening.
 *
 * Players see it once in a box, and pages left open get a "reload" banner when a new deploy lands.
 */
import { RANKS, RULES, SKY_FISH } from '@towncoded/shared';

export interface Release {
  /** Unique and never reused: players who saw this id are not shown it again. */
  id: string;
  /** Release day (YYYY-MM-DD). */
  date: string;
  en: { title: string; items: string[] };
  it: { title: string; items: string[] };
}

const files = import.meta.glob<Release>('./news/*.ts', { eager: true, import: 'default' });

export const CHANGELOG: readonly Release[] = [
  // The name of a file starts with day and time: the last one comes first.
  ...Object.keys(files).sort().reverse().map((name) => files[name]!),
  {
    id: '2026-12-22-spiriti-nuovi',
    date: '2026-12-22',
    en: {
      title: 'Your spirit, sculpted again',
      items: [
        'New face, hands and body: eyes that look around and blink, hair made of locks, clothes with real folds and patterns.',
        'Your looks stay as you chose them: same hairstyle, colours, outfit and hats, all redrawn.',
        'Spirits move better: knees and elbows, hair and sleeves that follow, a fierce look in duels.',
        'The embroidery of the Atelier follows the cloth, and the champion’s statue is carved from the new spirit.',
      ],
    },
    it: {
      title: 'Il tuo spirito, scolpito di nuovo',
      items: [
        'Volto, mani e corpo nuovi: occhi che si guardano intorno e sbattono le palpebre, capelli a ciocche, vestiti con pieghe e fantasie vere.',
        'Il tuo aspetto resta quello che hai scelto: stessa capigliatura, stessi colori, vestito e cappelli, tutti ridisegnati.',
        'Gli spiriti si muovono meglio: ginocchia e gomiti, capelli e maniche che seguono, sguardo deciso nei duelli.',
        'I ricami dell’Atelier seguono la stoffa, e la statua del campione è scolpita dallo spirito nuovo.',
      ],
    },
  },
  {
    id: '2026-12-22-luce-isola',
    date: '2026-12-22',
    en: {
      title: 'New light on the islands',
      items: [
        'Dawn, noon, sunset and night each have their own light, sky and shadows, and the clouds are soft and round.',
        'The lawn is alive: the grass moves in the wind and bends where you walk.',
        'At night lanterns and windows really light the ground around them.',
        'Waterfalls have new water, with foam and the colour of the sky.',
      ],
    },
    it: {
      title: 'Una luce nuova sulle isole',
      items: [
        'Alba, mezzogiorno, tramonto e notte hanno ognuno la sua luce, il suo cielo e le sue ombre, e le nuvole sono morbide e tonde.',
        'Il prato è vivo: l’erba si muove nel vento e si piega dove passi.',
        'Di notte lanterne e finestre illuminano davvero il terreno intorno.',
        'Le cascate hanno acqua nuova, con la schiuma e il colore del cielo.',
      ],
    },
  },
  {
    id: '2026-12-22-senza-cerchi',
    date: '2026-12-22',
    en: { title: 'No more circles around who works', items: ['The circles of light, the sparks and the extra speed near the spirits at work are gone: auras and clothes are easy to see again.'] },
    it: { title: 'Via i cerchi da chi lavora', items: ['Niente più cerchi di luce, lucine e velocità in più vicino agli spiriti che lavorano: aure e vestiti si vedono di nuovo bene.'] },
  },
  {
    id: '2026-12-22-corredo-da-passeggio',
    date: '2026-12-22',
    en: {
      title: 'Walking gear, redrawn',
      items: [
        'The straw sandals are woven for real, the thunder geta are lacquered, and both open a small wing of feathers.',
        'New feathers, tengu fan and paper umbrella: look at it from below while you glide, and closed on your back.',
        'The flying cloud is one soft cloud now, with curls of gold and a tail.',
      ],
    },
    it: {
      title: 'Le cose da passeggio, ridisegnate',
      items: [
        'I sandali di paglia sono intrecciati davvero, i geta del tuono sono laccati, e tutti e due aprono una piccola ala di piume.',
        'Nuove le piume, il ventaglio del tengu e l’ombrello di carta: guardalo da sotto mentre plani, e chiuso sulla schiena.',
        'La nuvola volante ora è una nuvola sola, morbida, con riccioli d’oro e una coda.',
      ],
    },
  },
  {
    id: '2026-12-22-aura-e-sfere',
    date: '2026-12-22',
    en: {
      title: 'Duels: light your aura',
      items: [
        'Hold E to charge your aura: it flares around you with its own roar while the energy rises.',
        'F throws a shot from afar, F held a great sphere. Slide, jump, guard, or send it back at the last moment.',
        'Faster duels: run-up from afar, blows that chain, shorter waits. The Tengu Master has learned it all too.',
        'On a phone there are two new buttons, Aura and Shot.',
      ],
    },
    it: {
      title: 'Duelli: accendi l’aura',
      items: [
        'Tieni premuto E per caricare l’aura: divampa intorno a te con il suo ruggito mentre l’energia sale.',
        'F lancia una sfera da lontano, F tenuto premuto una sfera grande. Schivala, saltala, parala o rispediscila all’ultimo momento.',
        'Duelli più veloci: scatto da lontano, colpi che si concatenano, meno attese. Li ha imparati anche il Maestro Tengu.',
        'Sul telefono ci sono due pulsanti nuovi, Aura e Sfera.',
      ],
    },
  },
  {
    id: '2026-12-22-luce-musica-statua',
    date: '2026-12-22',
    en: {
      title: 'Music that changes, the champion in stone',
      items: [
        'The music follows the season, the hour and what you do: drums when you run or fight, a flute when you fly.',
        'Champion of the month: whoever has the most points in the island games gets a statue in the square of every island. The first one arrives on 1 January.',
      ],
    },
    it: {
      title: 'La musica cambia, il campione di pietra',
      items: [
        'La musica segue la stagione, l’ora e quello che fai: tamburi quando corri o combatti, un flauto quando voli.',
        'Campione del mese: chi fa più punti nei giochi dell’isola ha una statua nella piazza di ogni isola. La prima arriva il 1° gennaio.',
      ],
    },
  },
  {
    id: '2026-12-22-pulsanti-nuovi',
    date: '2026-12-22',
    en: {
      title: 'New buttons, windows and titles',
      items: [
        'Buttons in rice paper and red lacquer that really sink when pressed: red is the main thing to do, green is what you have chosen.',
        'Buttons waiting for an answer show it with a small ring.',
        'New windows, and one new typeface for every title, the same on every device.',
        'On a phone, the round buttons of the walk have new drawings, and a gold ring shows how long until you can slide or throw again.',
      ],
    },
    it: {
      title: 'Pulsanti, finestre e titoli nuovi',
      items: [
        'Pulsanti di carta di riso e lacca rossa che si abbassano davvero quando li premi: il rosso è la cosa da fare, il verde è quello che hai scelto.',
        'I pulsanti che aspettano una risposta lo mostrano con un piccolo anello.',
        'Finestre nuove e un solo carattere per tutti i titoli, uguale su ogni dispositivo.',
        'Sul telefono i pulsanti rotondi della camminata hanno disegni nuovi, e un anello dorato dice quanto manca per scivolare o lanciare di nuovo.',
      ],
    },
  },
  {
    id: '2026-12-22-leone-sempre',
    date: '2026-12-22',
    en: { title: 'The snow lion, all year', items: ['The snow lion is now always in the shop, not only in winter.', 'It also has a longer back and stronger hind legs.'] },
    it: { title: 'Il leone delle nevi, tutto l’anno', items: ['Il leone delle nevi ora è sempre in vendita nel negozio, non solo d’inverno.', 'Ha anche la schiena più lunga e le zampe di dietro più forti.'] },
  },
  {
    id: '2026-12-22-voto-anello-pc',
    date: '2026-12-22',
    en: {
      title: 'The ring vote, readable on a computer',
      items: ['The column next to the island is wider and scrolls whole: the four themes stand one under the other, none of them cut off any more.'],
    },
    it: {
      title: 'Il voto dell’anello, leggibile anche da computer',
      items: ['La colonna accanto all’isola è più larga e scorre tutta: i quattro temi stanno uno sotto l’altro e nessuno viene più tagliato.'],
    },
  },
  {
    id: '2026-12-22-percorsi',
    date: '2026-12-22',
    en: {
      title: 'Build your own course',
      items: [
        'In Games there is a new tab, Courses: fly over the island and place rings, stones, clouds, planks and mushrooms. Finish it yourself and it is there for everybody.',
        'The others try to beat your time even when you are away, and whoever holds the record leaves a ghost to chase. Look for the red flags on the lawn.',
        'The grappling hook is gone from the walk: it was not fun enough.',
      ],
    },
    it: {
      title: 'Crea il tuo percorso',
      items: [
        'In Giochi c’è una scheda nuova, Percorsi: vola sull’isola e metti anelli, pietre, nuvole, assi e funghi. Finiscilo tu e sarà lì per tutti.',
        'Gli altri provano a battere il tuo tempo anche quando non ci sei, e chi ha il record lascia un fantasma da inseguire. Cerca le bandiere rosse sul prato.',
        'Il rampino non c’è più: non era abbastanza divertente.',
      ],
    },
  },
  {
    id: '2026-12-22-animali-vivi',
    date: '2026-12-22',
    en: {
      title: 'Pets and familiars really move',
      items: [
        'No more hopping on the spot next to your spirit: paws walk, tails wag, wings beat, ears and eyes move.',
        'While your AI works its familiar comes and goes around you, sits down to watch, stretches and washes; birds take off.',
        'In the garden pets lie down to sleep and close their eyes.',
      ],
    },
    it: {
      title: 'Animali e famigli si muovono davvero',
      items: [
        'Basta saltelli sul posto accanto allo spirito: le zampe camminano, le code scodinzolano, le ali battono, orecchie e occhi si muovono.',
        'Mentre la tua AI lavora il suo famiglio ti gira intorno, si siede a guardare, si stiracchia e si lava; gli uccelli si alzano in volo.',
        'In giardino gli animali si sdraiano per dormire e chiudono gli occhi.',
      ],
    },
  },
  {
    id: '2026-12-22-leone',
    date: '2026-12-22',
    en: {
      title: 'A new snow lion',
      items: ['The snow lion has been sculpted again: a mane of long silver locks, a black and gold mask with horns, turquoise signs and wide branches of gold on its armour.'],
    },
    it: {
      title: 'Il leone delle nevi, tutto nuovo',
      items: ['Il leone delle nevi è stato riscolpito: criniera a lunghe ciocche d’argento, maschera nera e oro con le corna, segni turchese e larghi rami d’oro sull’armatura.'],
    },
  },
  {
    id: '2026-12-22-maestro-tengu',
    date: '2026-12-22',
    en: {
      title: 'Train with the Tengu Master',
      items: [
        'A tengu now lives on a straw mat at the edge of the square. Walk up to him, or open “Duel” while walking, and challenge him: no other player needed.',
        `Four levels: Easy, Medium, Hard and Legend. He hits as hard as you do, he only gets quicker and smarter. Beat him for ${RULES.fight.practice.levels.easy.tokens}, ${RULES.fight.practice.levels.medium.tokens}, ${RULES.fight.practice.levels.hard.tokens} or ${RULES.fight.practice.levels.legend.tokens} island tokens, on top of the daily limit, and duel experience.`,
        'One challenge a day. It does not count for the weekly ranking, so try whatever you like.',
      ],
    },
    it: {
      title: 'Allenati con il Maestro Tengu',
      items: [
        'Su un tappeto di paglia al bordo della piazza ora vive un tengu. Avvicinati, oppure apri “Duello” mentre cammini, e sfidalo: non serve un altro giocatore.',
        `Quattro difficoltà: Facile, Medio, Difficile e Leggenda. Colpisce forte quanto te, diventa solo più veloce e più furbo. Se lo batti vinci ${RULES.fight.practice.levels.easy.tokens}, ${RULES.fight.practice.levels.medium.tokens}, ${RULES.fight.practice.levels.hard.tokens} o ${RULES.fight.practice.levels.legend.tokens} gettoni dell’isola, oltre il limite del giorno, ed esperienza nei duelli.`,
        'Una sfida al giorno. Non conta per la classifica della settimana, quindi prova quello che vuoi.',
      ],
    },
  },
  {
    id: '2026-12-22-rampino-e-bomba',
    date: '2026-12-22',
    en: {
      title: 'A bomb to get rid of',
      items: [
        'Firework bomb, a new game on the island: pass it on by touching the others. Nobody knows when it goes off, and whoever holds it flies away with the fireworks.',
      ],
    },
    it: {
      title: 'Una bomba di cui liberarsi',
      items: [
        'Bomba di fuochi d’artificio, un gioco nuovo sull’isola: passala toccando gli altri. Nessuno sa quando scoppia, e chi ce l’ha in mano vola via con i fuochi.',
      ],
    },
  },
  {
    id: '2026-12-22-pesca-e-tesoro',
    date: '2026-12-22',
    en: {
      title: 'Fishing on foot, a hidden treasure, pets that follow you',
      items: [
        `At the pool above the great waterfall you fish on foot: buy baits in the shop, cast, and pull at the right moment. ${SKY_FISH.length} new fish live only there, and everybody sees what you catch.`,
        'Every day a treasure is hidden on the island. The clue is in Games, Explore: go there and dig with B.',
        'Choose a pet that follows you while you walk: it smells the treasure and digs with you.',
        'All pets have their own voice: touch them, or walk past.',
      ],
    },
    it: {
      title: 'Pesca a piedi, un tesoro nascosto, animali che ti seguono',
      items: [
        `Alla pozza sopra la grande cascata si pesca a piedi: compra le esche nel negozio, lancia e tira al momento giusto. ${SKY_FISH.length} pesci nuovi vivono solo lì, e tutti vedono cosa peschi.`,
        'Ogni giorno sull’isola c’è un tesoro nascosto. L’indizio è in Giochi, Esplora: vai lì e scava con B.',
        'Scegli un animale che ti segue mentre cammini: fiuta il tesoro e scava con te.',
        'Ogni animale ha il suo verso: toccalo, o passagli vicino.',
      ],
    },
  },
  {
    id: '2026-12-22-iphone-schermo-notifiche',
    date: '2026-12-22',
    en: {
      title: 'iPhone: full screen and notifications',
      items: [
        'The app on the Home Screen has no more empty strips above the bar and below the island. Walking, photos and sky games now fill the whole screen.',
        'Up close, the dragon no longer flies in front of the island.',
        'Notifications that had stopped turn on again by themselves when you open the app. In “My spirits”, the Notifications panel has a “Send a test” button.',
      ],
    },
    it: {
      title: 'iPhone: schermo pieno e notifiche',
      items: [
        'L’app sulla schermata Home non ha più fasce vuote sopra la barra e sotto l’isola. Cammina, foto e giochi del cielo ora riempiono tutto lo schermo.',
        'Da vicino il drago non passa più davanti all’isola.',
        'Le notifiche che si erano fermate si riattivano da sole quando apri l’app. In “I miei spiriti”, nel riquadro Notifiche, c’è il tasto “Manda una prova”.',
      ],
    },
  },
  {
    id: '2026-12-22-cavalcature',
    date: '2026-12-22',
    en: {
      title: 'Mounts',
      items: [
        'In the shop: the celestial fox, the majestic tiger, the sky dragon and, only in winter, the snow lion. They come as an egg that hatches with your tasks.',
        'While walking press F, or the paw on a phone, to get on. The fox slides twice, the tiger leaps far, the lion runs on its own ice past the shore, the dragon flies.',
        'They live in a stable near your home and grow with the hours your AI works, up to a last look with new colours. Each one has its own voice.',
        'A friend can ride behind you. The forge makes saddles, bells and clan banners, and the lantern run has a board for who rides.',
      ],
    },
    it: {
      title: 'Le cavalcature',
      items: [
        'Nel negozio: la volpe celeste, la tigre maestosa, il drago del cielo e, solo d’inverno, il leone delle nevi. Arrivano in un uovo che si schiude con i tuoi task.',
        'Mentre cammini premi F, o la zampa sul telefono, per salire. La volpe scivola due volte, la tigre salta lontano, il leone corre sul suo ghiaccio oltre la riva, il drago vola.',
        'Vivono in una stalla vicino a casa e crescono con le ore di lavoro della tua AI, fino a un ultimo aspetto con colori nuovi. Ognuna ha il suo verso.',
        'Un amico può sedersi dietro di te. La forgia fa selle, sonagli e stendardi del clan, e la corsa delle lanterne ha una classifica per chi è in sella.',
      ],
    },
  },
  {
    id: '2026-12-22-anelli',
    date: '2026-12-22',
    en: {
      title: 'Choose the next ring of land',
      items: [
        'Bamboo grove, snow land, volcano or seashore: the people of the island vote how the next ring of land will look. One vote each, from the island panel.',
        'You can change your mind until the ring is ready. Then the most voted theme wins and the land keeps it forever.',
      ],
    },
    it: {
      title: 'Scegliete il prossimo anello di terra',
      items: [
        'Bosco di bambù, terra di neve, vulcano o riva del mare: gli abitanti votano come sarà il prossimo anello dell’isola. Un voto a testa, dal pannello dell’isola.',
        'Puoi cambiare idea finché l’anello non è pronto. Poi vince il tema più votato e la terra lo tiene per sempre.',
      ],
    },
  },
  {
    id: '2026-12-22-cielo',
    date: '2026-12-22',
    en: {
      title: 'A path in the sky',
      items: [
        'While you walk, look for the rock with two red poles near the great tree: platforms climb around it up to a bell above the clouds. A new course every week.',
        `Medals pay island tokens, up to ${RULES.sky.tokens.finish + RULES.sky.tokens.silver + RULES.sky.tokens.gold} a week, and the first time you ring the bell a trophy for your garden is yours.`,
        'Spotted mushrooms throw you up, and the whirls of wind carry you over the roofs to the other side of the island.',
        'Wind sandals leave petals behind you, Thunder geta small flames, and everybody leaves footprints in the snow.',
      ],
    },
    it: {
      title: 'Un sentiero nel cielo',
      items: [
        'Mentre cammini cerca la roccia con due pali rossi vicino al grande albero: le piattaforme gli salgono intorno fino a una campana sopra le nuvole. Ogni settimana il percorso è nuovo.',
        `Le medaglie valgono gettoni dell’isola, fino a ${RULES.sky.tokens.finish + RULES.sky.tokens.silver + RULES.sky.tokens.gold} a settimana, e la prima volta che suoni la campana vinci un trofeo per il giardino.`,
        'I funghi a pois ti lanciano in alto e i vortici di vento ti portano sopra i tetti fino all’altro lato dell’isola.',
        'I Sandali del vento lasciano petali dietro di te, le Geta del tuono piccole fiamme, e nella neve tutti lasciano impronte.',
      ],
    },
  },
  {
    id: '2026-12-22-case-a-piedi',
    date: '2026-12-22',
    en: {
      title: 'Walk into the homes',
      items: [
        'While walking, press E at a door: you go inside for real, room after room, up the stairs to the last floor.',
        'It works in every home of the island. If somebody else is inside you see each other, wave and dance together.',
        'To go out use the front door or Exit. In your own home one button lets you move the furniture.',
      ],
    },
    it: {
      title: 'Entra nelle case a piedi',
      items: [
        'Mentre cammini premi E davanti a una porta: entri davvero, una stanza dopo l’altra, su per le scale fino all’ultimo piano.',
        'Vale per tutte le case dell’isola. Se dentro c’è qualcuno vi vedete, vi salutate e ballate insieme.',
        'Per uscire usa la porta d’ingresso o Esci. In casa tua un pulsante ti fa spostare i mobili.',
      ],
    },
  },
  {
    id: '2026-12-22-compagnia',
    date: '2026-12-22',
    en: {
      title: 'The island in company',
      items: [
        'While walking press G (the hand on a phone): wave, bow, dance, sit on the grass, and high five with whoever is near.',
        'Press T near a friend to climb on their shoulders. They can throw you, too.',
        'Sit on the benches, on the edge by the waterfall and in the hot spring. Beat the taiko, ring the wind chime, feed the koi, and play the arcade cabinet for the best score of the day.',
        'When a friend is walking on your island a card tells you, and one tap takes you beside them. A phone notice exists too: it is off until you turn it on.',
      ],
    },
    it: {
      title: 'L’isola in compagnia',
      items: [
        'Mentre cammini premi G (la mano sul telefono): saluta, inchinati, balla, siediti sull’erba e batti il cinque con chi hai vicino.',
        'Premi T vicino a un amico per salirgli in spalla. Può anche lanciarti.',
        'Siediti sulle panchine, sul bordo della cascata e nell’onsen. Suona il taiko e la campanella, dai da mangiare alle koi, e gioca al cabinato per il punteggio migliore del giorno.',
        'Quando un amico cammina sulla tua isola te lo dice un riquadro, e con un tocco sei accanto a lui. C’è anche la notifica sul telefono: è spenta finché non la accendi.',
      ],
    },
  },
  {
    id: '2026-12-22-miei-spiriti',
    date: '2026-12-22',
    en: {
      title: 'My spirits, in five entries',
      items: [
        'No more long page: Spirit, Home, Shop, To do and AI. You open one and see only that.',
        'Each entry tells you how things are: what is ready, which AI is at work, how much Ki you can spend.',
        'On the phone the entries are at the bottom, under your thumb, next to the chat.',
      ],
    },
    it: {
      title: 'I miei spiriti, in cinque ingressi',
      items: [
        'Basta pagina lunga: Spirito, Casa, Negozio, Attività e AI. Ne apri uno e vedi solo quello.',
        'Ogni ingresso ti dice come va: cosa è pronto, quale AI sta lavorando, quanti Ki puoi spendere.',
        'Sul telefono gli ingressi sono in basso, sotto il pollice, accanto alla chat.',
      ],
    },
  },
  {
    id: '2026-12-22-percorso',
    date: '2026-12-22',
    en: {
      title: 'The season path',
      items: [
        `Every ${RULES.path.every} active days you get a prize: Ki, island tokens, capsules and three items made for this season. Find it in “My spirits” and in “To do”.`,
        'A day counts when your AI works or when you finish a daily mission. The days of this season you already played count too, so something may be waiting for you.',
        'Only by playing, never with real money. A day off takes nothing away, and the items come back every year with their season.',
      ],
    },
    it: {
      title: 'Il percorso della stagione',
      items: [
        `Ogni ${RULES.path.every} giorni attivi ricevi un premio: Ki, gettoni dell’isola, capsule e tre oggetti fatti per questa stagione. Lo trovi in “I miei spiriti” e in “Da fare”.`,
        'Un giorno conta quando la tua AI lavora o quando completi una missione giornaliera. Valgono anche i giorni di questa stagione che hai già giocato, quindi forse c’è già qualcosa per te.',
        'Solo giocando, mai con soldi veri. Un giorno di pausa non toglie niente, e gli oggetti tornano ogni anno con la loro stagione.',
      ],
    },
  },
  {
    id: '2026-12-22-prova',
    date: '2026-12-22',
    en: {
      title: 'Try the game without signing up',
      items: ['From the home page “Try it now” opens an island where you walk at once with a borrowed spirit: jump, slide, fly on the cloud and run through the lanterns. You can send it to a friend: it also opens at /try.'],
    },
    it: {
      title: 'Provare il gioco senza iscriversi',
      items: ['Dalla pagina iniziale “Prova subito” apre un’isola dove si cammina subito con uno spirito in prestito: si salta, si scivola, si vola sulla nuvola e si corre tra le lanterne. Puoi mandarla a un amico: si apre anche da /prova.'],
    },
  },
  {
    id: '2026-12-22-leggera',
    date: '2026-12-22',
    en: {
      title: 'A lighter island',
      items: [
        'The island looks the same and asks much less of your phone or computer: fewer stutters, and less battery while you just watch it.',
        'No more cubes while it loads: homes, trees and spirits grow out of the ground when they are ready.',
        'New crystals around the grown islands, and a soft light under them. The familiar graveyard is now lit by a full moon.',
        'Tidier pages: profile, games, clans and market. Off the island the chat is now in the top bar, so it no longer covers what you are reading.',
      ],
    },
    it: {
      title: 'Un’isola più leggera',
      items: [
        'L’isola è bella come prima ma chiede molto meno al telefono e al computer: meno scatti, e meno batteria quando la guardi soltanto.',
        'Niente più cubi mentre si carica: case, alberi e spiriti crescono dal terreno quando sono pronti.',
        'Cristalli nuovi attorno alle isole cresciute, con una luce morbida sotto. Il cimitero dei famigli ora è illuminato dalla luna piena.',
        'Pagine più ordinate: profilo, giochi, clan e mercato. Fuori dall’isola la chat ora sta nella barra in alto e non copre più quello che leggi.',
      ],
    },
  },
  {
    id: '2026-12-22-comodita',
    date: '2026-12-22',
    en: {
      title: 'Controller, map and trying things on',
      items: [
        'You can walk, play and fight with a controller, on a computer and on a phone. Connect it and press Menu to see the controls.',
        'While you walk there is a small map in the corner: your home, your friends, who is on foot and the lanterns of the run. Tap it or press M to make it bigger, or hide it.',
        'In the shop “Try it on” shows each item on your spirit while it walks and jumps: the umbrella glides, the fan jumps twice, the shoes run.',
      ],
    },
    it: {
      title: 'Controller, mappa e prova addosso',
      items: [
        'Puoi camminare, giocare e combattere con un controller, su computer e su telefono. Collegalo e premi Menu per vedere i comandi.',
        'Mentre cammini c’è una piccola mappa nell’angolo: casa tua, i tuoi amici, chi è a piedi e le lanterne della corsa. Toccala o premi M per ingrandirla, oppure nascondila.',
        'Nel negozio “Prova addosso” ti fa vedere ogni oggetto sul tuo spirito mentre cammina e salta: l’ombrello plana, il ventaglio salta due volte, le scarpe corrono.',
      ],
    },
  },
  {
    id: '2026-12-22-pioggia',
    date: '2026-12-22',
    en: { title: 'The rain falls again', items: ['Rain and storms were frozen in the air: now the drops fall and the puddles ripple. With “reduce motion” on, rain, snow and petals fall slowly instead of standing still.'] },
    it: { title: 'La pioggia torna a cadere', items: ['Pioggia e temporali restavano fermi in aria: ora le gocce cadono e le pozze si increspano. Con “riduci movimento” attivo, pioggia, neve e petali scendono piano invece di stare fermi.'] },
  },
  {
    id: '2026-12-22-stili',
    date: '2026-12-22',
    en: {
      title: 'Fighting styles',
      items: [
        `Duels now give experience: ${RULES.fight.growth.win} if you win, ${RULES.fight.growth.lose} if you lose. The duels you already fought count too.`,
        'Each level unlocks a style: bamboo sword, war fans, spear and prayer beads, each with its own moves, trails and sounds. Pick yours in “Duel” while you walk. It works on king of the hill too.',
        'Strength stays the same for everybody: a style changes how you look, not how hard you hit.',
        'The special move sounds different for every aura.',
      ],
    },
    it: {
      title: 'Stili di combattimento',
      items: [
        `I duelli ora danno esperienza: ${RULES.fight.growth.win} se vinci, ${RULES.fight.growth.lose} se perdi. Contano anche quelli che hai già fatto.`,
        'Ogni livello sblocca uno stile: spada di bambù, ventagli, lancia e rosario, ognuno con mosse, scie e suoni suoi. Scegli il tuo in “Duello” mentre cammini. Vale anche nel re della collina.',
        'La forza resta uguale per tutti: lo stile cambia come combatti a vedersi, non quanto fai male.',
        'La mossa speciale ha un suono diverso per ogni aura.',
      ],
    },
  },
  {
    id: '2026-12-22-giochi-isola',
    date: '2026-12-22',
    en: {
      title: 'Games on the island',
      items: [
        'On foot, open “Games” at the top: tag, hide and seek (you turn into a lantern, a bush, a barrel) and king of the hill with the blows of the duels. Two of you are enough, and whoever is online here gets an invitation.',
        'Throw what the season gives with a click or Q: snowballs in winter, petals in spring.',
        `A ghost shows up ${RULES.isle.ghosts.perDay} times a day at a surprise hour: catch it together. Every evening, at an hour that always changes, there is a game night with double tokens. You can turn on a notification before it starts.`,
        `Playing gives island tokens, up to ${RULES.isle.dayCap} a day (${RULES.isle.nightCap} with the game night). They buy hats and trophies that Ki cannot buy. The best of the week wears the crown for the next one.`,
        'Fixed in duels: with a mouse, left and right click now strike and guard as they should.',
      ],
    },
    it: {
      title: 'Giochi sull’isola',
      items: [
        'Mentre cammini apri “Giochi” in alto: acchiapparella, nascondino (diventi una lanterna, un cespuglio, un barile) e re della collina con i colpi dei duelli. Bastate in due, e chi è online qui riceve l’invito.',
        'Lancia quello che offre la stagione con un clic o con Q: palle di neve in inverno, petali in primavera.',
        `Un fantasma appare ${RULES.isle.ghosts.perDay} volte al giorno a un’ora a sorpresa: prendetelo insieme. Ogni sera, a un orario che cambia sempre, c’è la serata giochi con gettoni doppi. Se vuoi, una notifica ti avvisa prima.`,
        `Giocando vinci gettoni dell’isola, fino a ${RULES.isle.dayCap} al giorno (${RULES.isle.nightCap} con la serata giochi). Comprano cappelli e trofei che con i Ki non si possono avere. Chi vince la settimana porta la corona in quella dopo.`,
        'Corretto nei duelli: con il mouse, clic sinistro e destro ora colpiscono e parano come devono.',
      ],
    },
  },
  {
    id: '2026-12-22-kon-tappe',
    date: '2026-12-22',
    en: {
      title: 'Kon explains better',
      items: [
        'Close Kon’s card and the fox goes to the bar at the top: tap it whenever you like. A tour left halfway goes on from the same stop.',
        'At each stop you really do the thing: plant a seed, cast the line, greet a neighbour. If you cannot do it now, Kon tells you why and goes on.',
        'On foot your garden is always visible: tap it to plant, water and harvest.',
        'Island order and surprise of the day: you see what you can do now and, if you cannot, what is missing and from when.',
      ],
    },
    it: {
      title: 'Kon spiega meglio',
      items: [
        'Chiudi il popup di Kon e la volpe va nella barra in alto: toccala quando vuoi. Un giro lasciato a metà riparte dalla stessa tappa.',
        'A ogni tappa fai davvero la cosa: pianti un seme, lanci la lenza, saluti un vicino. Se adesso non puoi, Kon ti dice perché e va avanti.',
        'Camminando il tuo orto si vede sempre: toccalo per piantare, annaffiare e raccogliere.',
        'Ordine dell’isola e sorpresa del giorno: vedi cosa puoi fare adesso e, se non puoi, cosa manca e da quando.',
      ],
    },
  },
  {
    id: '2026-12-22-duelli',
    date: '2026-12-22',
    en: {
      title: 'Duels on the island',
      items: [
        `Walk up to another player and press R, or open “Duel” at the top while walking. If they accept, you fight right there: ${RULES.fight.rounds} rounds of ${RULES.fight.roundMs / 1000} seconds.`,
        'Quick blows, charged blows, guard, dodge with Shift and a special move that charges while you fight. Its look changes with your aura.',
        'Mind the edge: whoever falls off the island loses the round at once.',
        'Everyone has the same strength and no Ki are at stake. Wins count for a weekly ranking, and anyone on the island can watch from up close.',
      ],
    },
    it: {
      title: 'Duelli sull’isola',
      items: [
        `Avvicinati a un altro giocatore e premi R, oppure apri “Duello” in alto mentre cammini. Se accetta si combatte lì dove siete: ${RULES.fight.rounds} round da ${RULES.fight.roundMs / 1000} secondi.`,
        'Colpi rapidi, colpi caricati, parata, schivata con Shift e una mossa speciale che si carica combattendo. Il suo aspetto cambia con la tua aura.',
        'Attento al bordo: chi cade giù dall’isola perde subito il round.',
        'Tutti hanno la stessa forza e non ci sono Ki in palio. Le vittorie contano per una classifica settimanale, e chi è sull’isola può guardare da vicino.',
      ],
    },
  },
  {
    id: '2026-12-22-vista-libera',
    date: '2026-12-22',
    en: {
      title: 'Walking with a clear view',
      items: ['The keys no longer stay on screen: press “?” at the top, or H, to see them for a few seconds.', 'On a computer the round buttons are gone, and the chat is transparent until you use it. On phones the buttons are lighter.'],
    },
    it: {
      title: 'Cammina con la vista libera',
      items: ['I tasti non restano più a schermo: premi “?” in alto, oppure H, per vederli qualche secondo.', 'Al computer i pulsanti tondi non ci sono più e la chat è trasparente finché non la usi. Sul telefono i pulsanti sono più leggeri.'],
    },
  },
  {
    id: '2026-12-22-kon',
    date: '2026-12-22',
    en: {
      title: 'Kon shows you around',
      items: [
        `Press Walk and then “Tour with Kon”: a fox leads you to the places of the island and lets you try them. ${RULES.guide.stepKi} Ki for each stop, a capsule at the end.`,
        'Surprise of the day: every day a different activity gives double. It is in the bar at the top, with a ×2.',
        'Tips, one at a time, when something is waiting for you. Turn them off with a tap.',
        'Tidier bars, and one menu for everything else. Draw your fortune, greet and visit other spirits from the site too.',
        'Walking starts with a wide view of the island. On phones: a stick under your thumb, bigger buttons, two fingers to zoom.',
      ],
    },
    it: {
      title: 'Kon ti fa da guida',
      items: [
        `Premi Cammina e poi “Giro con Kon”: una volpe ti porta nei posti dell’isola e te li fa provare. ${RULES.guide.stepKi} Ki per ogni tappa, una capsula alla fine.`,
        'Sorpresa del giorno: ogni giorno un’attività diversa dà il doppio. La trovi nella barra in alto, con un ×2.',
        'Suggerimenti, uno alla volta, quando qualcosa ti aspetta. Si spengono con un tocco.',
        'Barre più ordinate e un menu unico per tutto il resto. Peschi la fortuna, saluti e vai a trovare gli altri spiriti anche dal sito.',
        'La camminata parte con una vista larga dell’isola. Sul telefono: leva sotto il pollice, pulsanti più grandi, due dita per avvicinare la visuale.',
      ],
    },
  },
  {
    id: '2026-12-22-listino',
    date: '2026-12-22',
    en: {
      title: 'Credits follow today’s model prices',
      items: [
        `Claude Opus 5.6 counts. New weights from the official price list: Opus 1, Sonnet ${RULES.credits.modelWeights.sonnet}, Haiku ${RULES.credits.modelWeights.haiku}, Fable ${RULES.credits.modelWeights.fable}.`,
        'Tokens read again from the cache now count less, like their price. Nothing to update on your computer.',
      ],
    },
    it: {
      title: 'I crediti seguono i prezzi di oggi',
      items: [
        `Claude Opus 5.6 conta. Nuovi pesi dal listino ufficiale: Opus 1, Sonnet ${RULES.credits.modelWeights.sonnet}, Haiku ${RULES.credits.modelWeights.haiku}, Fable ${RULES.credits.modelWeights.fable}.`,
        'I token riletti dalla cache ora valgono meno, come il loro prezzo. Non devi aggiornare niente sul computer.',
      ],
    },
  },
  {
    id: '2026-12-22-nuvola',
    date: '2026-12-22',
    en: {
      title: 'Fan, umbrella and a flying cloud',
      items: [
        'Tengu fan: press jump again in mid-air for a second jump.',
        'Paper umbrella: hold jump and glide down slowly.',
        'Flying cloud: not for sale and extremely rare, it can turn up while your AI works, you fish or you harvest. Press F to ride it, even past the edge of the island.',
        'Fan and umbrella are in the shop, tab “Walking”. In the lantern run they do not count.',
      ],
    },
    it: {
      title: 'Ventaglio, ombrello e nuvola volante',
      items: [
        'Ventaglio del tengu: premi di nuovo salto mentre sei in aria e salti una seconda volta.',
        'Ombrello di carta: tieni premuto salto e scendi piano, planando.',
        'Nuvola volante: non è in vendita ed è rarissima, può spuntare mentre la tua AI lavora, peschi o raccogli. Premi F per salirci, anche oltre il bordo dell’isola.',
        'Ventaglio e ombrello sono nel negozio, scheda “Cammina”. Nella corsa delle lanterne non contano.',
      ],
    },
  },
  {
    id: '2026-12-22-tasti',
    date: '2026-12-22',
    en: {
      title: 'Walking: keys fixed',
      items: [
        'Fixed: after some keys or a right click the spirit could keep walking by itself.',
        'Hold C to crouch: the button is now on the screen. In full screen (⛶), with Chrome or Edge, Ctrl works too.',
      ],
    },
    it: {
      title: 'Cammina: tasti sistemati',
      items: [
        'Corretto: dopo alcuni tasti o un clic destro lo spirito poteva continuare a camminare da solo.',
        'Tieni premuto C per accovacciarti: ora il pulsante è sullo schermo. A schermo intero (⛶), con Chrome o Edge, funziona anche Ctrl.',
      ],
    },
  },
  {
    id: '2026-12-22-magazzino',
    date: '2026-12-22',
    en: {
      title: 'A storage that never blocks you',
      items: [
        `Prize box: with the storage full, capsules and expeditions still give their prize, up to ${RULES.prizeBox} more. Pets no longer stay stuck, and nothing expires.`,
        `Recycle your spare capsule items in My plot: they become fragments, and at the forge ${RULES.recycle.perCopy} of the same rarity stand in for a missing copy.`,
        `More room: buy ${RULES.storageExtra.slots} storage places at a time, from ${RULES.storageExtra.base} Ki.`,
        'The forge now warns you before it uses a copy that is on display.',
      ],
    },
    it: {
      title: 'Un magazzino che non ti blocca più',
      items: [
        `Cassetta dei premi: a magazzino pieno, capsule e spedizioni danno lo stesso il premio, fino a ${RULES.prizeBox} in più. Gli animali non restano più bloccati e nulla scade.`,
        `Ricicla i doppioni delle capsule in Il mio terreno: diventano frammenti, e alla forgia ${RULES.recycle.perCopy} della stessa rarità valgono una copia mancante.`,
        `Più spazio: compri ${RULES.storageExtra.slots} posti di magazzino alla volta, da ${RULES.storageExtra.base} Ki.`,
        'La forgia ora ti avvisa prima di usare una copia esposta.',
      ],
    },
  },
  {
    id: '2026-12-22-insieme',
    date: '2026-12-22',
    en: {
      title: 'Nobody gets stuck waiting',
      items: [
        `Island order: in the last ${RULES.orderHelpDays} days of the week anyone can cover the missing pieces (star maps too), ${RULES.orderHelpPieces} of their own for each one.`,
        `Twin lantern: if no neighbour accepts your offer in ${RULES.commissionSoloHours} hours, it is finished by itself.`,
        'Two offers from different workshops now join by themselves instead of waiting for each other.',
      ],
    },
    it: {
      title: 'Nessuno resta più bloccato',
      items: [
        `Ordine dell’isola: negli ultimi ${RULES.orderHelpDays} giorni della settimana chiunque può coprire i pezzi mancanti (anche le mappe stellari), ${RULES.orderHelpPieces} dei suoi per ognuno.`,
        `Lanterna gemella: se nessun vicino accetta la tua offerta entro ${RULES.commissionSoloHours} ore, si completa da sola.`,
        'Due offerte di botteghe diverse ora si uniscono da sole invece di aspettarsi a vicenda.',
      ],
    },
  },
  {
    id: '2026-12-22-scarpe',
    date: '2026-12-22',
    en: {
      title: 'Faster shoes, higher jumps',
      items: [
        'In the shop, tab “Walking”: two pairs of shoes make your spirit faster, a crane feather makes it jump higher.',
        'The Tengu feather doubles the height of your jump. It is not for sale: very rarely it turns up while your AI works, you fish or you harvest.',
        'Press Shift while walking to slide away fast, once every 3 seconds (» on touch screens).',
        'Hold C (or tap ⤓ on touch screens) to crouch: you go slowly and cannot fall off an edge.',
        'In the lantern run nothing changes: same speed and same jump for everyone.',
        'Shop tidied up: readable prices, aligned cards, and “Bought!” no longer stretches the page.',
        'Point at or tap “needs rank …” to read how to reach that rank and what you still need.',
      ],
    },
    it: {
      title: 'Scarpe più veloci, salti più alti',
      items: [
        'Nel negozio, scheda “Cammina”: due paia di scarpe rendono il tuo spirito più veloce, una piuma di gru lo fa saltare più in alto.',
        'La Piuma di tengu raddoppia l’altezza del salto. Non si compra: molto di rado spunta mentre la tua AI lavora, peschi o raccogli.',
        'Mentre cammini premi Shift per una scivolata veloce, una ogni 3 secondi (» sul telefono).',
        'Tieni premuto C (o tocca ⤓ sul telefono) per accovacciarti: vai piano e non puoi cadere dai bordi.',
        'Nella corsa delle lanterne non cambia niente: stessa velocità e stesso salto per tutti.',
        'Negozio sistemato: prezzi leggibili, schede allineate, e “Comprato!” non allunga più la pagina.',
        'Passa sopra a “serve il grado …”, o toccalo, per leggere come arrivarci e quanto ti manca.',
      ],
    },
  },
  {
    id: '2026-12-22-parla',
    date: '2026-12-22',
    en: {
      title: 'Talk while you walk',
      items: [
        'The chat stays on the island while you walk. On a computer press Enter, write, press Enter again.',
        'What you write floats over your spirit’s head for a few seconds: signed-in players on the island see it as you move.',
        'You can hear steps on grass and stone, jumps and landings, also those of spirits walking near you.',
        'Fixed: after a walk, the view of a home could slip out of its window.',
      ],
    },
    it: {
      title: 'Parla mentre cammini',
      items: [
        'La chat resta sull’isola mentre cammini. Sul computer premi Invio, scrivi e premi di nuovo Invio.',
        'Quello che scrivi appare per qualche secondo sulla testa del tuo spirito: chi è entrato con il suo account e guarda l’isola lo vede mentre ti muovi.',
        'Si sentono i passi sull’erba e sulla pietra, i salti e gli atterraggi, anche degli spiriti che camminano vicino a te.',
        'Corretto: dopo una camminata la vista della casa poteva uscire dalla sua finestra.',
      ],
    },
  },
  {
    id: '2026-12-22-cammina',
    date: '2026-12-22',
    en: {
      title: 'Walk on your island',
      items: [
        'Press Walk on the island and steer your spirit: run, jump, look around. Whoever is watching sees you live.',
        'Stand in front of a home, the shrine or the waterfall to go in, play or fish.',
        'Try the lantern run: a new course every day, against the ghosts of the best runs.',
      ],
    },
    it: {
      title: 'Cammina sulla tua isola',
      items: [
        'Premi Cammina sull’isola e guida il tuo spirito: corri, salta, guardati intorno. Chi sta guardando ti vede dal vivo.',
        'Fermati davanti a una casa, al santuario o alla cascata per entrare, giocare o pescare.',
        'Prova la corsa delle lanterne: un percorso nuovo ogni giorno, contro i fantasmi delle corse migliori.',
      ],
    },
  },
  {
    id: '2026-12-21-arcipelago',
    date: '2026-12-21',
    en: {
      title: 'Night archipelago',
      items: [
        'Watch the island dragon grow and discover the stars of your spirit in Activities.',
        'Explore forgotten terraces, combine two owned auras and send a familiar on a journey.',
        'Visit the night stalls between 20:00 and 05:00 Rome time. Bargain before spending Ki.',
      ],
    },
    it: {
      title: 'Arcipelago notturno',
      items: [
        'Guarda crescere il drago dell’isola e scopri le stelle del tuo spirito in Attività.',
        'Esplora le terrazze dimenticate, combina due aure e manda un familiare in spedizione.',
        'Visita le bancarelle dalle 20 alle 5, ora di Roma. Puoi trattare prima di spendere Ki.',
      ],
    },
  },
  {
    id: '2026-12-20-sky-games',
    date: '2026-12-20',
    en: {
      title: 'Two games in the sky',
      items: [
        'Choose Sky next to Photo on the 3D island. Line up the moon in three views and download your prints.',
        'Fly a kite through twelve rings and race your best flight. The record stays on this device.',
      ],
    },
    it: {
      title: 'Due giochi nel cielo',
      items: [
        'Scegli Cielo accanto a Foto sull’isola 3D. Allinea la luna in tre vedute e scarica le tue stampe.',
        'Guida un aquilone tra dodici cerchi e sfida il tuo volo migliore. Il record resta su questo dispositivo.',
      ],
    },
  },
  {
    id: '2026-12-19-lacca',
    date: '2026-12-19',
    en: {
      title: 'Thatch, lacquer and gold',
      items: [
        'See the lanterns on the thatched hut, seasonal tree canopies and soft shadows along the paths.',
        'Open a tiled façade to find a mountain skyline behind your room.',
        'Follow the curved bamboo channels and inspect the stitches on your haori from collar to hem.',
      ],
    },
    it: {
      title: 'Paglia, lacca e oro',
      items: [
        'Scopri le lanterne della capanna, le chiome di stagione e le ombre morbide lungo i sentieri.',
        'Apri la facciata con il tetto di tegole e guarda le montagne dietro la tua stanza.',
        'Segui le curve dei canali di bambù e osserva i ricami sul tuo haori dal collo fino all’orlo.',
      ],
    },
  },
  {
    id: '2026-12-19-bambu',
    date: '2026-12-19',
    en: {
      title: 'A spark in the bamboo',
      items: [
        'Open a home like a pop-up book. Try three free bamboo puzzles and ring every bell in order.',
        'Solve your own track, display it at home and replay the best route left by a visitor.',
        'Embroider your haori with sashiko stitches and match the doorway curtain.',
      ],
    },
    it: {
      title: 'Una scintilla nel bambù',
      items: [
        'Apri la casa come un libro. Prova tre piste gratuite e fai suonare le campane in ordine.',
        'Risolvi la tua pista, esponila in casa e rivedi il percorso migliore lasciato da chi ti visita.',
        'Ricama il tuo haori con il sashiko e abbina la tenda della porta.',
      ],
    },
  },
  {
    id: '2026-12-19-casa',
    date: '2026-12-19',
    en: {
      title: 'Make room for memories',
      items: [
        'Choose a piece in the floor plan and tap a clear point across the room. Rotate it or fine-tune its position with the arrows before saving.',
        'The island diary now recovers earlier plots and building milestones where dated records survive.',
        'Catalogs and menus share a compact set of color icons.',
      ],
    },
    it: {
      title: 'Una casa piena di ricordi',
      items: [
        'Scegli un arredo nella pianta e tocca un punto libero della stanza. Prima di salvare puoi ruotarlo e regolare la posizione con le frecce.',
        'Il diario dell’isola recupera le assegnazioni e le costruzioni precedenti al censimento quando esiste un documento datato.',
        'Cataloghi e menu condividono una nuova raccolta di icone a colori.',
      ],
    },
  },
  {
    id: '2026-12-19-festa',
    date: '2026-12-19',
    en: {
      title: 'The lantern festival',
      items: [
        'Meet the four stall keepers in Activities. Bring one ingredient each day to collect stamps, earn a ration and decorate your square.',
        'Vote for the lantern colours, join the seasonal standings and support your clan in three raid phases.',
        'Choose a place on the floor plan to move and turn furniture. Guests can try the lights and take a closer look at an object.',
        'Follow home changes from the first census, catch a sky ferry on the map and discover new gardens, outfits and pet details.',
      ],
    },
    it: {
      title: 'La festa delle lanterne',
      items: [
        'Incontra i quattro ospiti nelle Attività. Porta un ingrediente al giorno per raccogliere timbri, ottenere una razione e decorare la piazza.',
        'Vota i colori delle lanterne, partecipa alla coppa stagionale e aiuta il clan nelle tre fasi della difesa.',
        'Scegli un posto sulla pianta per spostare e ruotare gli arredi. Gli ospiti possono provare le luci e osservare gli oggetti da vicino.',
        'Segui le case dal primo censimento, sali sul traghetto dalla mappa e scopri nuovi giardini, abiti e dettagli degli animali.',
      ],
    },
  },
  {
    id: '2026-12-19-mare',
    date: '2026-12-19',
    en: {
      title: 'Beyond the harbour',
      items: [
        'Collect three lights in each maze. Explore the archipelago and caves every week, and step into a new dream every day. Donate relics to the island museum and keep a copy in your journal.',
        'Save up to three casts, compare fish weights and catch fish together. Grow hybrids in your greenhouse and cook provisions for the mountains.',
        'Read your pet’s diary and unlock accessories through care. Try new lighting, save two room layouts and photograph your home or island.',
        'Try the district map lesson and follow the growth of your island in the diary, from its founding to the latest public work.',
        'See earnings and connection details in Today. On phones, jump between activities, your plot and your home from the bottom bar.',
      ],
    },
    it: {
      title: 'Oltre il porto',
      items: [
        'Raccogli tre luci in ogni labirinto. Esplora l’arcipelago e le grotte ogni settimana ed entra in un sogno diverso ogni giorno. Dona le reliquie al museo e conservane una copia nel diario.',
        'Accumula fino a tre lanci, confronta il peso delle catture e pesca insieme agli altri. Coltiva ibridi nella serra e prepara provviste per la montagna.',
        'Leggi il diario del tuo animale e sblocca accessori prendendotene cura. Prova le luci, salva due disposizioni dei mobili e fotografa la casa o l’isola.',
        'Prova la guida nella mappa dei quartieri e ripercorri nel diario la storia dell’isola, dalla fondazione all’ultima opera pubblica.',
        'Controlla entrate e connessione in Oggi. Sul telefono trovi attività, lotto e casa nella barra in basso.',
      ],
    },
  },
  {
    id: '2026-12-12-atlas',
    date: '2026-12-12',
    en: {
      title: 'A treasure hunt on your island',
      items: [
        'Open the district map to chase three clues alone or with a friend on the same device. Every miss adds three seconds. No Ki required.',
        'See local event times and the spirit tree in Calendar. The tree grows with public works and shines in the colour of the leading trade.',
        'Find seasonal clues in your fish album and see the best catches in the island diary.',
      ],
    },
    it: {
      title: 'Caccia al tesoro sull’isola',
      items: [
        'Apri la mappa dei quartieri e segui gli indizi da solo o in due sullo stesso dispositivo. Ogni errore aggiunge tre secondi. Nessuna puntata in Ki.',
        'Nel calendario trovi gli orari locali e l’albero spirituale. Cresce con le opere pubbliche e brilla del colore del mestiere dominante.',
        'Gli indizi sono nell’album dei pesci e le migliori catture nella galleria del diario dell’isola.',
      ],
    },
  },
  {
    id: '2026-12-12-vive',
    date: '2026-12-12',
    en: {
      title: 'Today on your island',
      items: [
        'See your savings goal, harvests and last AI signals in My spirits. Filter your inventory and preview homes on your own plot.',
        'The first 300 Ki are protected from weekly offerings. Tied islands share the cup prize, with the daily leaderboard cap.',
        'Switch between automatic, light and high 3D quality, or hide controls for photos.',
      ],
    },
    it: {
      title: 'Oggi sulla tua isola',
      items: [
        'Nei tuoi spiriti trovi obiettivo di risparmio, raccolti e ultimi segnali AI. Filtra gli oggetti e prova le case sul tuo lotto.',
        'I primi 300 Ki sono esenti dall’offerta settimanale. Le isole a pari merito dividono il premio della Coppa, con il limite giornaliero della classifica.',
        'Scegli la grafica 3D automatica, leggera o alta e nascondi i comandi per le foto.',
      ],
    },
  },
  {
    id: '2026-12-12-cerca-e-badge',
    date: '2026-12-12',
    en: {
      title: 'Search and badge progress',
      items: [
        '🔍 in the top bar: find spirits, clans and items from any page.',
        'On profiles, the badges not earned yet show how close you are (for example 74/100).',
        'Easier to read: better contrast on buttons and tabs in the light themes, underlined links in text.',
      ],
    },
    it: {
      title: 'Ricerca e avanzamento dei badge',
      items: [
        '🔍 nella barra in alto: trovi spiriti, clan e oggetti da qualsiasi pagina.',
        'Sui profili, i badge non ancora presi mostrano quanto manca (per esempio 74/100).',
        'Più leggibile: contrasto migliore su bottoni e schede nei temi chiari, link sottolineati nel testo.',
      ],
    },
  },
  {
    id: '2026-12-12-benvenuto',
    date: '2026-12-12',
    en: {
      title: 'First-day path, mentors, deals and guestbooks',
      items: [
        'New players get a first-day path on My spirits: each step gives a small Ki gift.',
        `Newcomers can choose a veteran as mentor: when they reach ${RANKS[RULES.mentorGoalLevel]!.title}, both are rewarded.`,
        `Every week ${RULES.weeklyDeals} shop items are ${Math.round(RULES.weeklyDealDiscount * 100)}% off (🏷 in the shop).`,
        'Leave a sticker in the guestbook of a home you visit; the island cup rewards the island that worked most.',
        'After a few hours away, My spirits sums up what changed. The tutorial has a search box and "?" hints explain ranks, auras, deals and games.',
      ],
    },
    it: {
      title: 'Percorso del primo giorno, maestri, offerte e libro degli ospiti',
      items: [
        'I nuovi giocatori hanno un percorso del primo giorno in I miei spiriti: ogni passo dà un piccolo regalo in Ki.',
        `I nuovi arrivati possono scegliere un veterano come maestro: quando arrivano a ${RANKS[RULES.mentorGoalLevel]!.title}, vengono premiati tutti e due.`,
        `Ogni settimana ${RULES.weeklyDeals} oggetti del negozio costano il ${Math.round(RULES.weeklyDealDiscount * 100)}% in meno (🏷 nel negozio).`,
        'Lascia un adesivo nel libro degli ospiti delle case che visiti; la coppa delle isole premia l’isola che ha lavorato di più.',
        'Dopo qualche ora di assenza, I miei spiriti riassume cosa è cambiato. Il tutorial ha una ricerca e i "?" spiegano gradi, aure, offerte e giochi.',
      ],
    },
  },
  {
    id: '2026-12-12-audit-paga',
    date: '2026-12-12',
    en: {
      title: 'Long days are paid in full',
      items: [
        `After ${RULES.dailyTaskCap} tasks in a day, the time you keep working is paid again (only the task count stops).`,
        'Island news now shows when someone lets a wish lantern float (the wish stays private).',
      ],
    },
    it: {
      title: 'Le giornate lunghe pagate per intero',
      items: [
        `Dopo ${RULES.dailyTaskCap} task in un giorno, il tempo che continui a lavorare viene di nuovo pagato (si ferma solo il conteggio dei task).`,
        'Le notizie dell’isola ora mostrano quando qualcuno libera una lanterna dei desideri (il desiderio resta privato).',
      ],
    },
  },
  {
    id: '2026-12-10-mappa-in-dettaglio',
    date: '2026-12-10',
    en: {
      title: 'A closer look at the illustrated island',
      items: [
        'The illustrated map zooms in when you choose a district destination. The Panorama and Homes buttons also work in this view.',
        'The mobile island summary shows the total number of lots after an expansion.',
        'Detailed 3D models use fewer rendering resources when the island updates.',
      ],
    },
    it: {
      title: 'L’isola illustrata da vicino',
      items: [
        'La mappa illustrata si avvicina quando scegli una destinazione. Anche i pulsanti Panorama e Case funzionano in questa vista.',
        'Il riepilogo mobile mostra il totale corretto dei lotti dopo un’espansione.',
        'I modelli 3D dettagliati usano meno risorse grafiche quando l’isola si aggiorna.',
      ],
    },
  },
  {
    id: '2026-12-10-luoghi-pubblici',
    date: '2026-12-10',
    en: {
      title: 'Village landmarks and the sky ferry',
      items: [
        'The shrine, hot springs, ramen alley, arcade and other public landmarks have new 3D models. Paper lanterns and windows light up at dusk.',
        'Garden beds and stone paths link the island rings and their buildings. Snow settles on the roofs and along the paths.',
        'The sky ferry moors at a new pier at the edge of the island. The night market, traveling merchant and wish lanterns have new details.',
        'Petals, falling leaves and snow follow the weather across the whole island. At dusk, watch for foxfires near the shore.',
        'The district map marks your destination in 3D. You can move the view freely as soon as you arrive. An illustrated view keeps the island accessible when WebGL is unavailable.',
        'The island switcher stays compact on phones held sideways, leaving room to tap spirits and rotate the view.',
        'The April shop previews now show the detailed seed chest, brocade loom and animated bush warbler.',
      ],
    },
    it: {
      title: 'Nuovi luoghi del villaggio e traghetto celeste',
      items: [
        'Santuario, onsen, vicolo del ramen, sala giochi e altre opere pubbliche hanno nuovi modelli 3D. Lanterne e finestre si accendono al tramonto.',
        'Aiuole e sentieri in pietra collegano gli anelli dell’isola e i loro edifici. La neve si posa sui tetti e lungo i sentieri.',
        'Il traghetto celeste attracca a un nuovo molo sul bordo dell’isola. Mercato notturno, mercante viandante e lanterne dei desideri hanno nuovi dettagli.',
        'Petali, foglie e fiocchi seguono il meteo su tutta l’isola. Al crepuscolo, vicino alla riva, si scorgono i fuochi fatui.',
        'La mappa dei quartieri indica la destinazione nella scena 3D. Una volta arrivato puoi muovere liberamente l’inquadratura. Se WebGL non è disponibile, puoi esplorare una vista illustrata.',
        'In orizzontale la barra delle isole resta compatta, lasciando spazio per toccare gli spiriti e ruotare l’inquadratura.',
        'Le anteprime di aprile mostrano i modelli dettagliati della cassetta, del telaio con broccato e dell’uguisu animato.',
      ],
    },
  },
  {
    id: '2026-12-10-april-editions',
    date: '2026-12-10',
    en: {
      title: 'Coming in April 2027',
      items: ['April’s numbered editions are a paulownia seed chest for the garden, a Nishijin loom for the workshop, and a bush warbler that guides pets home from expeditions.'],
    },
    it: {
      title: 'In arrivo ad aprile 2027',
      items: ['Le edizioni numerate di aprile sono la cassetta portasemi di paulonia per l’orto, il telaio di Nishijin per la bottega e l’uguisu che guida a casa gli animali in spedizione.'],
    },
  },
  {
    id: '2026-12-09-paesaggio',
    date: '2026-12-09',
    en: {
      title: 'Workshops and a new look for the island',
      items: [
        'All seven trades have their own 3D workshop, from the forge to the observatory. Lanterns glow, and snow covers workshops and the detailed roofs of homes.',
        'The great cherry tree has new branches and seasonal foliage. The waterfalls start in pools and disappear into spray. Rain leaves ripples on the island.',
        'The district map follows the island’s coastline. The homepage shows an island postcard and lets you start or pause the 3D preview.',
      ],
    },
    it: {
      title: 'Nuove botteghe e un’isola rinnovata',
      items: [
        'Tutti e sette i mestieri hanno una bottega 3D distinta, dalla fucina all’osservatorio. Le lanterne si accendono e la neve si posa sulle botteghe e sui tetti dettagliati delle case.',
        'Il grande ciliegio ha nuovi rami e cambia con le stagioni. Le cascate partono da sorgenti e si sciolgono nella nebbiolina. La pioggia increspa le pozzanghere.',
        'La mappa dei quartieri segue il profilo dell’isola. Dalla home puoi vedere la cartolina e attivare o fermare l’anteprima 3D.',
      ],
    },
  },
  {
    id: '2026-12-08-aure-tridimensionali',
    date: '2026-12-08',
    en: {
      title: 'New shapes for auras and trails',
      items: [
        'All eight auras and five trails have new 3D shapes, from gilded lotus petals to the porcelain sky dragon. Spin the spirit in the shop and try the same effect by day and by night.',
        'The home aquarium has a lacquered frame, moving water and recognizable fish. A new pond view shows the fishing float, and the garden changes as it grows.',
        'The island, shrine and shop have clearer icons and controls on phones. You can see how many tasks remain before a room or floor is ready.',
      ],
    },
    it: {
      title: 'Nuove forme per aure e scie',
      items: [
        'Le otto aure e le cinque scie hanno nuove forme in 3D, dai petali di loto dorati al drago del cielo in porcellana. Gira lo spirito nel negozio e prova lo stesso effetto di giorno e di notte.',
        'L’acquario di casa ha una cornice laccata, acqua in movimento e pesci riconoscibili. Il galleggiante si vede sul nuovo fondale della pesca e l’orto cambia man mano che cresce.',
        'Isola, santuario e negozio hanno icone e comandi più leggibili sul telefono. Puoi vedere quanti task mancano prima che una stanza o un piano siano pronti.',
      ],
    },
  },
  {
    id: '2026-12-08-energia',
    date: '2026-12-08',
    en: {
      title: 'Energy auras, useful rooms, the attack',
      items: [
        'Auras and trails now have a 3D preview in the shop. New energy auras: crimson, azure and sovereign; the golden and thunder auras are now living flames.',
        'Every limited edition and every room has a useful perk now: more casts or seeds a day, a faster garden or workshop, shorter expeditions, an easier omamori. The shop shows it.',
        `Rooms and floors are built by your AI's finished tasks after you pay (${Math.min(...Object.values(RULES.homePartTasks))}-${Math.max(...Object.values(RULES.homePartTasks))} tasks, one at a time). Rooms you already have stay built.`,
        `New shrine game, the attack: aimed (${RULES.games.attack.aimed.cost} Ki, ${Math.round(RULES.games.attack.aimed.chance * 1000) / 10}% chance to take ${RULES.games.attack.aimed.max.toLocaleString('en')} Ki) or random (${RULES.games.attack.random.cost} Ki, ${Math.round(RULES.games.attack.random.chance * 1000) / 10}% for up to ${RULES.games.attack.random.max.toLocaleString('en')}), ${RULES.games.attack.aimed.perWeek} of each a week. Failed attacks feed the lottery pot.`,
        'A daily invitation to the lottery, and on your island, blackjack tables and challenges float on screen until you close them.',
      ],
    },
    it: {
      title: 'Aure di energia, stanze utili, l’attacco',
      items: [
        'Aure e scie hanno l’anteprima 3D nel negozio. Nuove aure di energia: cremisi, azzurra e sovrana; l’aura dorata e quella del tuono ora sono fiamme vive.',
        'Ogni edizione limitata e ogni stanza ora ha un vantaggio utile: più pescate o semi al giorno, orto o bottega più veloci, spedizioni più brevi, omamori più facile. Il negozio lo mostra.',
        `Stanze e piani li costruiscono i task finiti dalla tua AI dopo il pagamento (${Math.min(...Object.values(RULES.homePartTasks))}-${Math.max(...Object.values(RULES.homePartTasks))} task, uno alla volta). Le stanze che hai già restano costruite.`,
        `Nuovo gioco del santuario, l’attacco: mirato (${RULES.games.attack.aimed.cost} Ki, ${(Math.round(RULES.games.attack.aimed.chance * 1000) / 10).toLocaleString('it')}% di prendere ${RULES.games.attack.aimed.max.toLocaleString('it')} Ki) o casuale (${RULES.games.attack.random.cost} Ki, ${(Math.round(RULES.games.attack.random.chance * 1000) / 10).toLocaleString('it')}% di prendere fino a ${RULES.games.attack.random.max.toLocaleString('it')}), ${RULES.games.attack.aimed.perWeek} per tipo a settimana. Gli attacchi falliti finiscono nel montepremi della lotteria.`,
        'Un invito al giorno per la lotteria e, sulla tua isola, i tavoli di blackjack e le sfide restano a girare sullo schermo finché non li chiudi.',
      ],
    },
  },
  {
    id: '2026-12-08-audit',
    date: '2026-12-08',
    en: {
      title: 'Blackjack invitations and small fixes',
      items: [
        'The storage counter in your plot now shows the real room left (free plot spots count as storage too).',
        'Errors from boosts, the garden and blackjack tables are now explained in your language.',
        `Blackjack invitations now last ${RULES.games.bjHours / 24} days. Whoever is invited and says no, or never answers, pays ${Math.round(RULES.games.bjSnubFee * 100)}% of the stake: half to the dealer, half to their island (not answering costs it only the first ${RULES.games.bjSnubUnansweredMax} times in a row with the same player). The dealer always gets the whole stake back.`,
        'A twin lantern taken apart gives back the piece of the workshop that made it.',
        `You can now stake up to ${RULES.games.dailyCap.toLocaleString('en')} Ki a day in the shrine games.`,
        'Dark theme: the menu on the island page is readable again without hovering.',
      ],
    },
    it: {
      title: 'Inviti a blackjack e piccole correzioni',
      items: [
        'Il contatore del magazzino nel terreno mostra lo spazio vero che resta (anche i posti liberi del terreno contano come magazzino).',
        'Gli errori di acceleratori, orto e tavoli di blackjack ora sono spiegati nella tua lingua.',
        `Gli inviti a blackjack ora durano ${RULES.games.bjHours / 24} giorni. Chi è invitato e dice di no, o non risponde, paga il ${Math.round(RULES.games.bjSnubFee * 100)}% della puntata: metà a chi ha distribuito, metà alla sua isola (non rispondere costa solo le prime ${RULES.games.bjSnubUnansweredMax} volte di fila con lo stesso giocatore). Il banco riceve sempre indietro tutta la puntata.`,
        'Una lanterna delle due botteghe smontata restituisce il pezzo della bottega che l’ha fatta.',
        `Ora puoi puntare fino a ${RULES.games.dailyCap.toLocaleString('it')} Ki al giorno nei giochi del santuario.`,
        'Tema scuro: il menu della pagina dell’isola si legge di nuovo senza passarci sopra.',
      ],
    },
  },
  {
    id: '2026-12-05-daily-cap-2000',
    date: '2026-12-05',
    en: {
      title: 'A day can pay more Ki',
      items: [
        `The daily Ki cap rises to ${RULES.dailyHardCap.toLocaleString('en')} Ki, on the same curve as before. If you already reached the old cap today, new work pays again from where you stopped.`,
      ],
    },
    it: {
      title: 'Una giornata può dare più Ki',
      items: [
        `Il tetto di Ki al giorno sale a ${RULES.dailyHardCap.toLocaleString('it')} Ki, con la stessa curva di prima. Se oggi eri già fermo al vecchio tetto, il lavoro nuovo torna a pagare da dove ti eri fermato.`,
      ],
    },
  },
  {
    id: '2026-12-04-storage-room',
    date: '2026-12-04',
    en: {
      title: 'More room in your storage',
      items: [
        'Decorations and pets placed inside your home or on the flying islet no longer fill your storage: every room you build is real extra space.',
        'Twin workshop lanterns cannot be sold or gifted, so the workshop now lets you take one apart to free room (you get the piece back).',
      ],
    },
    it: {
      title: 'Più spazio in magazzino',
      items: [
        'Decorazioni e animali piazzati dentro casa o sull’isolotto volante non occupano più il magazzino: ogni stanza che costruisci è spazio vero in più.',
        'Le lanterne delle due botteghe non si vendono né si regalano: ora nella bottega puoi smontarne una per liberare posto (ti torna il pezzo).',
      ],
    },
  },
  {
    id: '2026-12-02-games-cap-bj-close',
    date: '2026-12-02',
    en: {
      title: 'More Ki for the shrine games',
      items: [
        `You can now stake up to ${RULES.games.dailyCap} Ki a day in the shrine games.`,
        'Blackjack: a dealer who closes their own table now loses the stake, because they have already seen their cards. A table nobody plays still closes by itself with the stake back.',
      ],
    },
    it: {
      title: 'Più Ki per i giochi del santuario',
      items: [
        `Ora puoi puntare fino a ${RULES.games.dailyCap} Ki al giorno nei giochi del santuario.`,
        'Blackjack: chi chiude da sé il proprio tavolo ora perde la puntata, perché ha già visto le sue carte. Un tavolo dove nessuno gioca si chiude ancora da solo e ridà la puntata.',
      ],
    },
  },
  {
    id: '2026-12-01-spend-ki-graphics',
    date: '2026-12-01',
    en: { title: 'New art for the shrine and your home', items: ['Blackjack has a rice-paper deck. The shop shows the seasonal collection and previews of auras and trails. Explore each floor and room from your home interior.'] },
    it: { title: 'Nuova grafica per il santuario e la casa', items: ['Il blackjack ha un mazzo in carta di riso. Il negozio mostra le edizioni stagionali e le anteprime di aure e scie. Negli interni puoi visitare ogni piano e stanza.'] },
  },
  {
    id: '2026-12-01-bet-invite-switch',
    date: '2026-12-01',
    en: { title: 'Choose your shrine notices', items: ['In the notice settings there is a new switch for when another player bets against you (a challenge or a blackjack table for you), apart from the results of your bets. Turn each on or off.'] },
    it: { title: 'Scegli le notifiche del santuario', items: ['Nelle impostazioni delle notifiche c’è un interruttore nuovo per quando un giocatore scommette contro di te (una sfida o un tavolo di blackjack per te), separato dai risultati delle tue scommesse. Puoi attivarli o spegnerli uno per uno.'] },
  },
  {
    id: '2026-12-01-bj-open-tables',
    date: '2026-12-01',
    en: { title: 'Open blackjack tables everywhere', items: ['When a player opens a blackjack table for anyone, the 🃏 button shows it on every page, island view included. Tap it to sit down.'] },
    it: { title: 'Tavoli di blackjack aperti ovunque', items: ['Quando un giocatore apre un tavolo di blackjack per tutti, il bottone 🃏 lo mostra su ogni pagina, anche nella vista dell’isola. Toccalo per sederti.'] },
  },
  {
    id: '2026-12-01-spend-ki',
    date: '2026-12-01',
    en: {
      title: 'New ways to spend Ki',
      items: [
        'Blackjack between players at the shrine: open a table, invite someone or leave it open to all, and play your hand first as the dealer.',
        'Limited editions: three numbered pieces each month (12, 6 and 3 copies). When the month ends they are gone from the shop, and only the market can sell them.',
        'A bigger home: up to two floors and six rooms, with more spots for furniture. The aquarium room shows more fish, the onsen brings pets home sooner.',
        `Boosts: ripen the garden, call a pet home from an expedition, or cast once more today (up to ${RULES.boosts.fishPrices.length} a day).`,
        'Auras and trails for your spirit, in the shop: light around it, and a trail while it walks.',
      ],
    },
    it: {
      title: 'Nuovi modi di spendere i Ki',
      items: [
        'Blackjack tra giocatori al santuario: apri un tavolo, inviti qualcuno o lo lasci aperto a tutti, e giochi la tua mano per primo come banco.',
        'Edizioni limitate: tre pezzi numerati ogni mese (12, 6 e 3 copie). Finito il mese spariscono dal negozio e si trovano solo al mercato.',
        'Casa più grande: fino a due piani e sei stanze, con più posti per i mobili. La stanza acquario mostra più pesci, l’onsen fa tornare prima gli animali.',
        `Acceleratori: fai maturare l’orto, richiama un animale dalla spedizione o pesca ancora oggi (fino a ${RULES.boosts.fishPrices.length} volte al giorno).`,
        'Aure e scie per il tuo spirito, nel negozio: luce attorno a lui e una scia mentre cammina.',
      ],
    },
  },
  {
    id: '2026-12-01-gamblers-board',
    date: '2026-12-01',
    en: {
      title: 'The gamblers’ board',
      items: ['The shrine games page has a board of every player: bets, wins, Ki staked and won, balance and best win. Sort it as you like and find yourself highlighted.'],
    },
    it: {
      title: 'La classifica dei giocatori',
      items: ['La pagina dei giochi del santuario ha una classifica di tutti i giocatori: scommesse, vittorie, Ki puntati e vinti, saldo e vincita migliore. Puoi ordinarla come vuoi e trovi la tua riga evidenziata.'],
    },
  },
  {
    id: '2026-12-01-audit-games',
    date: '2026-12-01',
    en: {
      title: 'Small fixes to the shrine challenges',
      items: [
        'Answering a challenge on the games page now clears the ⚔️ button at once, and a new challenge appears on the games page without reloading.',
      ],
    },
    it: {
      title: 'Piccole correzioni alle sfide del santuario',
      items: [
        'Rispondere a una sfida dalla pagina dei giochi ora toglie subito il pulsante ⚔️, e una nuova sfida compare nella pagina dei giochi senza ricaricare.',
      ],
    },
  },
  {
    id: '2026-12-01-alerts-donors-weekly',
    date: '2026-12-01',
    en: {
      title: 'Challenges you can’t miss, donor ranks and richer weekly missions',
      items: [
        'A challenge for you shows as a ⚔️ button that bobs on every page: open it to accept or decline. Results pop up even if you were away.',
        `Donor ranks: giving ${RULES.donorTiers.map((d) => d.ki).join(', ')} Ki to public works earns a badge and a thank-you of up to ${RULES.donorTiers[RULES.donorTiers.length - 1]!.reward} Ki.`,
        `Weekly missions pay much more, plus +${RULES.questWeekTiers.map((x) => x.ki).join('/+')} Ki for 2 and 3 done, and monthly prizes for full weeks.`,
        'Shrine game notices can be switched off in the notification settings. The shooting star is gone.',
      ],
    },
    it: {
      title: 'Sfide da non perdere, gradi dei donatori e missioni settimanali più ricche',
      items: [
        'Una sfida per te compare come un pulsante ⚔️ che si muove su ogni pagina: aprilo per accettare o rifiutare. I risultati compaiono anche se eri via.',
        `Gradi dei donatori: chi dona ${RULES.donorTiers.map((d) => d.ki).join(', ')} Ki alle opere pubbliche riceve un distintivo e un grazie fino a ${RULES.donorTiers[RULES.donorTiers.length - 1]!.reward} Ki.`,
        `Le missioni settimanali pagano molto di più, con +${RULES.questWeekTiers.map((x) => x.ki).join('/+')} Ki per 2 e 3 completate e premi mensili per le settimane piene.`,
        'Le notifiche dei giochi del santuario si possono spegnere nelle impostazioni. La stella cadente non c’è più.',
      ],
    },
  },
  {
    id: '2026-11-30-crate-popup',
    date: '2026-11-30',
    en: {
      title: 'Shrine games: always see the result',
      items: [
        'Opening the mystery fish crate shows the fish you found in a popup, with its rarity.',
        'Every bet shows its result in a popup. Challenges, races and lotteries that end while you are away pop up on your next visit.',
        `You can now send up to ${RULES.games.duelMaxOpen} challenges at once, even several to the same player.`,
      ],
    },
    it: {
      title: 'Giochi del santuario: vedi sempre com’è andata',
      items: [
        'Aprendo la cassa misteriosa del pesce, un popup ti mostra il pesce trovato e quanto è raro.',
        'Ogni scommessa mostra il risultato in un popup. Sfide, corse e lotterie che finiscono mentre non ci sei compaiono alla tua prossima visita.',
        `Ora puoi lanciare fino a ${RULES.games.duelMaxOpen} sfide insieme, anche più di una allo stesso giocatore.`,
      ],
    },
  },
  {
    id: '2026-11-30-missions-week',
    date: '2026-11-30',
    en: {
      title: 'Richer daily missions',
      items: [
        `Each daily mission now pays ${RULES.dailyMissionReward} Ki, and finishing all of them adds ${RULES.dailyMissionBonus} Ki more.`,
        `New weekly prize: every ${RULES.dailyWeekDays} days with all missions done you get ${RULES.dailyWeekPrize} Ki. Missed days never reset the count.`,
      ],
    },
    it: {
      title: 'Missioni giornaliere più ricche',
      items: [
        `Ogni missione giornaliera ora vale ${RULES.dailyMissionReward} Ki, e completarle tutte ne aggiunge altri ${RULES.dailyMissionBonus}.`,
        `Nuovo premio settimanale: ogni ${RULES.dailyWeekDays} giorni con tutte le missioni completate ricevi ${RULES.dailyWeekPrize} Ki. I giorni saltati non azzerano il conteggio.`,
      ],
    },
  },
  {
    id: '2026-11-30-clan-courtyard',
    date: '2026-11-30',
    en: {
      title: 'Visit your clan courtyard',
      items: ['Explore the hall with your clan banner and visit the dojo, hot spring and koi pond as your clan builds them.', 'Winning a fishing cup puts a golden carp trophy on display in the courtyard.'],
    },
    it: {
      title: 'Visita il cortile del tuo clan',
      items: ['Esplora la sala con lo stendardo del tuo clan. Quando il clan costruisce il dojo, l’onsen o lo stagno delle koi, puoi visitarli nel cortile.', 'Quando il clan vince una coppa di pesca, nel cortile compare il trofeo con la carpa dorata.'],
    },
  },
  {
    id: '2026-11-30-washitsu',
    date: '2026-11-30',
    en: {
      title: 'Inside your home',
      items: ['Your home has woven tatami, a shoji window overlooking Mount Fuji, a crane scroll and a paper lantern by the entrance.', 'The camera frames the whole room on phones. Switch to the dark theme to see moonlight on the lake.'],
    },
    it: {
      title: 'Dentro la tua casa',
      items: ['In casa trovi tatami intrecciati, una finestra shōji sul Fuji, un dipinto con due gru e una lanterna di carta all’ingresso.', 'Sul telefono la stanza si vede per intero. Con il tema scuro, la luna si riflette sul lago.'],
    },
  },
  {
    id: '2026-11-30-album-garden-art',
    date: '2026-11-30',
    en: {
      title: 'New details on your plot',
      items: ['The four album prizes now have detailed 3D models.', 'The twin workshop lantern lights up at dusk. In the garden, sprouts grow into flowers and ripe tomatoes.'],
    },
    it: {
      title: 'Nuovi dettagli sul tuo terreno',
      items: ['I quattro premi degli album hanno nuovi modelli 3D.', 'La lanterna delle due botteghe si accende al tramonto. Nell’orto i germogli diventano fiori e poi pomodori maturi.'],
    },
  },
  {
    id: '2026-11-30-audit-fixes',
    date: '2026-11-30',
    en: {
      title: 'Many small fixes, and clearer AIs at work',
      items: [
        'The island and the spirit card say which AI is working now (Claude, Codex…), with numbers when two have the same name.',
        'The 7-day gift no longer shows a gift you already claimed as still to claim, even after a day change or in another tab.',
        'Codex, Gemini CLI and Copilot CLI now report with their own hooks, like Claude Code: ask your AI to update TownCoded (Codex asks you to approve the hooks once with /hooks).',
        'Market, races and challenges check what you confirmed: a listing, offer or race that changed meanwhile is refused with a clear message and nothing is spent.',
        'Rock-paper-scissors draws show as draws, gifts and accepted offers respect the storage limit, and the album remembers items you gave away.',
        'Dialogs keep the keyboard inside and Escape closes only the top one.',
      ],
    },
    it: {
      title: 'Tante piccole correzioni, e IA al lavoro più chiare',
      items: [
        'L’isola e la scheda dello spirito dicono quale IA sta lavorando adesso (Claude, Codex…), con un numero quando due hanno lo stesso nome.',
        'Il regalo dei 7 giorni non mostra più da riscattare un regalo già riscosso, anche dopo il cambio di giorno o in un’altra scheda.',
        'Codex, Gemini CLI e Copilot CLI ora segnalano con i propri hook, come Claude Code: chiedi alla tua IA di aggiornare TownCoded (Codex ti chiede una volta di approvare gli hook con /hooks).',
        'Mercato, corse e sfide controllano quello che hai confermato: un annuncio, un’offerta o una corsa cambiati nel frattempo vengono rifiutati con un messaggio chiaro e non spendi nulla.',
        'Il pareggio a morra cinese appare come pareggio, regali e offerte accettate rispettano il limite del deposito e l’album ricorda gli oggetti che hai ceduto.',
        'Le finestre tengono la tastiera al loro interno ed Esc chiude solo quella in primo piano.',
      ],
    },
  },
  {
    id: '2026-11-29-houses-pond-lantern',
    date: '2026-11-29',
    en: { title: 'Roofs, koi and lantern light', items: ['Huts have layered straw, minka and machiya have distinct roofs, and pagodas have deeper eaves. Koi stand out in the pond, and stone lanterns glow through their openings at night.'] },
    it: { title: 'Tetti, koi e luce di lanterna', items: ['La capanna ha fasci di paglia più visibili, minka e machiya si distinguono a colpo d’occhio e la pagoda ha gronde più profonde. Le koi risaltano nello stagno e di notte la luce filtra dalle finestrelle della lanterna.'] },
  },
  {
    id: '2026-11-29-island-visual-polish',
    date: '2026-11-29',
    en: { title: 'A clearer view of the island', items: ['Spirit labels take up less room, Houses frames the selected home, and the mobile panorama shows more of the village. Moonlight picks out the roofs and the great sakura has a more open canopy.'] },
    it: { title: 'L’isola si vede meglio', items: ['Le etichette occupano meno spazio, la vista Case inquadra il lotto selezionato e la panoramica mobile mostra meglio il villaggio. La luce lunare fa risaltare i tetti e il grande sakura ha una chioma più aperta.'] },
  },
  {
    id: '2026-11-29-dark-theme',
    date: '2026-11-29',
    en: { title: 'Light and dark themes', items: ['Use the switch in the top bar to change the site’s appearance. Your browser remembers your choice.'] },
    it: { title: 'Tema chiaro e tema scuro', items: ['Usa lo switch nella barra in alto per cambiare aspetto al sito. Il browser ricorda la tua scelta.'] },
  },
  {
    id: '2026-11-29-clans-grow',
    date: '2026-11-29',
    en: {
      title: 'Clans that grow',
      items: [
        `Clans now level up with the hours their members work. At level 2 the founder gets the ${RULES.clanCreateCost} Ki back; from level 3 every member gets Ki and an item at each level. Founders of the clans that already exist got their ${RULES.clanCreateCost} Ki back today.`,
        `A clan hall with a treasury (up to ${RULES.clanDepositPerDay} Ki a day each) and buildings: dojo, onsen and pond. Clan missions every day and every week, a board per active member (small clans can win), a monthly tournament.`,
        `Perks for members: ${Math.round(RULES.clanShopDiscount * 100)}% off in the shop, +${Math.round(RULES.clanTogetherBonus * 100)}% when three work together, material swaps. Events: surprise yokai, fireworks night, fishing cup, Sunday lottery, travelling merchant, birthday.`,
        'The leader can now rename the clan and its tag (the first time free), name a vice and a treasurer; saving the settings no longer makes the clan private by mistake.',
      ],
    },
    it: {
      title: 'Clan che crescono',
      items: [
        `I clan ora salgono di livello con le ore di lavoro dei membri. Al livello 2 il fondatore riavrà i ${RULES.clanCreateCost} Ki; dal livello 3 ogni membro riceve Ki e un oggetto a ogni livello. Chi ha fondato i clan che esistono già ha riavuto oggi i suoi ${RULES.clanCreateCost} Ki.`,
        `Una sala del clan con il tesoro (fino a ${RULES.clanDepositPerDay} Ki al giorno a testa) e gli edifici: dojo, onsen e stagno. Missioni di clan ogni giorno e ogni settimana, una classifica per membro attivo (anche i clan piccoli possono vincere), un torneo ogni mese.`,
        `Vantaggi per i membri: ${Math.round(RULES.clanShopDiscount * 100)}% di sconto nel negozio, +${Math.round(RULES.clanTogetherBonus * 100)}% quando lavorano in tre insieme, scambio di materiali. Eventi: yokai a sorpresa, notte dei fuochi, gara di pesca, lotteria della domenica, mercante viaggiatore, compleanno.`,
        'Il capo ora può cambiare nome e sigla del clan (la prima volta gratis) e nominare un vice e un tesoriere; salvare le impostazioni non rende più il clan privato per sbaglio.',
      ],
    },
  },
  {
    id: '2026-11-29-shrine-bets-clear',
    date: '2026-11-29',
    en: {
      title: 'Betting made clear, and 1 vs 1 challenges',
      items: [
        `The shrine games page now explains how to bet in three steps, shows every game even before it opens, and counts down to the moment your spirit can bet (after ${RULES.games.minDays} days on the island and ${RULES.games.minTasks} tasks).`,
        `Carp race: bet on tonight's race or up to ${RULES.games.raceDaysAhead} evenings ahead.`,
        `New: challenge another player 1 vs 1 at dice or rock-paper-scissors. They have ${RULES.games.duelHours} hours to accept; the winner takes both stakes. Find it in the games or with ⚔️ on a player's profile.`,
        'The "?" explanations no longer show twice or slip under the island.',
      ],
    },
    it: {
      title: 'Scommesse più chiare e sfide 1 contro 1',
      items: [
        `La pagina dei giochi del santuario spiega come scommettere in tre passi, mostra tutti i giochi anche prima che si aprano e fa il conto alla rovescia fino al momento in cui il tuo spirito può scommettere (dopo ${RULES.games.minDays} giorni sull’isola e ${RULES.games.minTasks} task).`,
        `Corsa delle carpe: punta su stasera o fino a ${RULES.games.raceDaysAhead} sere in anticipo.`,
        `Novità: sfida un altro giocatore 1 contro 1 a dadi o carta-sasso-forbici. Ha ${RULES.games.duelHours} ore per accettare; chi vince prende le due puntate. La trovi nei giochi o con ⚔️ sul profilo di un giocatore.`,
        'Le spiegazioni "?" non escono più doppie e non finiscono sotto l’isola.',
      ],
    },
  },
  {
    id: '2026-11-29-moonlit-plaza',
    date: '2026-11-29',
    en: { title: 'A moonlit plaza', items: ['Small stone lights cast a warm glow around the great tree at dusk. Look for the moon on clear nights.', 'Rain streaks slant in the wind, and rainbows fade softly into the sky.'] },
    it: { title: 'La piazza al chiaro di luna', items: ['Al crepuscolo, piccole lampade di pietra illuminano i sentieri attorno al grande albero. Nelle notti serene si vede la luna.', 'La pioggia si inclina con il vento e l’arcobaleno sfuma nel cielo.'] },
  },
  {
    id: '2026-11-29-water-and-wildflowers',
    date: '2026-11-29',
    en: { title: 'Water and wildflowers', items: ['Highlights run down the island’s waterfalls. Seasonal wildflowers brighten the meadow, and the sky has new daylight and twilight colors.'] },
    it: { title: 'Cascate e fiori di campo', items: ['I riflessi scorrono lungo le cascate dell’isola. I fiori cambiano con le stagioni e il cielo ha nuovi colori di giorno e al crepuscolo.'] },
  },
  {
    id: '2026-11-29-garden-seeds', date: '2026-11-29',
    en: { title: 'Garden: three seeds and the weather', items: [
      `The garden grows for hours again: pick quick radishes (${RULES.gardenSeeds.quick!.hours} h), vegetables (${RULES.gardenSeeds.classic!.hours} h) or a pumpkin for the night (${RULES.gardenSeeds.slow!.hours} h). Longer seeds pay more.`,
      'Sun at planting makes it grow faster, fog and snow slower, rain waters it for you. Your AI working still speeds it up.',
    ] },
    it: { title: 'Orto: tre semi e il meteo', items: [
      `L’orto torna a crescere in ore: scegli ravanelli rapidi (${RULES.gardenSeeds.quick!.hours} ore), ortaggi (${RULES.gardenSeeds.classic!.hours} ore) o una zucca per la notte (${RULES.gardenSeeds.slow!.hours} ore). I semi più lunghi rendono di più.`,
      'Il sole alla semina lo fa crescere prima, nebbia e neve dopo, la pioggia lo annaffia da sola. La tua AI che lavora lo accelera ancora.',
    ] },
  },
  {
    id: '2026-11-29-drifting-clouds',
    date: '2026-11-29',
    en: { title: 'Clouds on the breeze', items: ['Soft white clouds drift around the island, and waterfall foam spreads at the base of the cliffs.'] },
    it: { title: 'Nuvole al vento', items: ['Nuvole bianche e leggere scorrono attorno all’isola, e la schiuma delle cascate si allarga ai piedi delle scogliere.'] },
  },
  {
    id: '2026-11-29-fishing-garden-levels', date: '2026-11-29',
    en: { title: 'Fishing and garden: more turns, ten levels, golden jackpots', items: [
      `Fishing: ${RULES.fishPerDay} casts a day, one every ${RULES.fishCooldownMinutes} minutes. Garden: up to ${RULES.gardenPerDay} seeds a day.`,
      `Rod and garden now have ${RULES.rodLevels.length} levels: every level pays a bit more, and the last ones take months.`,
      `${RULES.goldChance * 100}% chance on every cast and harvest of a golden fish or crop worth up to ${RULES.goldFishKi[RULES.goldFishKi.length - 1]} Ki. Rare crops now pay ${RULES.gardenRareKiMult}×.`,
    ] },
    it: { title: 'Pesca e orto: più turni, dieci livelli, colpi d’oro', items: [
      `Pesca: ${RULES.fishPerDay} lanci al giorno, uno ogni ${RULES.fishCooldownMinutes} minuti. Orto: fino a ${RULES.gardenPerDay} semine al giorno.`,
      `Canna e orto ora hanno ${RULES.rodLevels.length} livelli: ogni livello rende un po’ di più, e gli ultimi richiedono mesi.`,
      `${RULES.goldChance * 100}% di probabilità a ogni lancio e raccolto di un pesce o ortaggio d’oro che vale fino a ${RULES.goldFishKi[RULES.goldFishKi.length - 1]} Ki. Gli ortaggi rari ora valgono ${RULES.gardenRareKiMult}×.`,
    ] },
  },
  {
    id: '2026-11-29-iphone-safe-areas', date: '2026-11-29',
    en: { title: 'Better on iPhone', items: [
      'In the app installed on iPhone the top bar no longer slips under the clock and the notch: the menu is reachable again, and the bottom buttons stay above the home bar.',
      'If the phone takes the 3D view away while the app is in the background, the island comes back by itself instead of an empty sky.',
    ] },
    it: { title: 'Meglio su iPhone', items: [
      'Nell’app installata su iPhone la barra in alto non finisce più sotto l’orologio e il notch: il menu si raggiunge di nuovo, e i tasti in basso restano sopra la barra Home.',
      'Se il telefono toglie la vista 3D mentre l’app è in background, l’isola torna da sola invece di un cielo vuoto.',
    ] },
  },
  {
    id: '2026-11-29-quick-turns', date: '2026-11-29',
    en: { title: 'Fairer anti-cheat', items: [
      'Quick back-and-forth with your AI (many short tasks in a row) no longer triggers the anti-cheat: those flags have been lifted and earnings are back to normal.',
      'The workshop commission now tells you when you need a piece of your material to offer or join.',
    ] },
    it: { title: 'Anti-trucco più giusto', items: [
      'Le chiacchierate a botta e risposta con la tua AI (tanti task brevi di fila) non fanno più scattare l’anti-trucco: quelle segnalazioni sono state tolte e i guadagni sono tornati normali.',
      'La commissione tra botteghe ora ti dice quando ti serve un pezzo del tuo materiale per offrire o unirti.',
    ] },
  },
  {
    id: '2026-11-29-sky-and-sound',
    date: '2026-11-29',
    en: {
      title: 'A softer sky and soundtrack',
      items: ['Lower clouds frame the floating island, and the classic view gains a layered horizon that changes with time and weather.', 'Ambient music plays gentle plucked melodies. Fishing bites and wish lanterns have softer chimes.'],
    },
    it: {
      title: 'Un cielo e una colonna sonora più delicati',
      items: ['Banchi di nuvole più bassi incorniciano l’isola. Nella vista classica il cielo sfuma verso l’orizzonte e cambia con l’ora e il meteo.', 'La musica d’ambiente ha nuove melodie pizzicate. Le abboccate e le lanterne dei desideri hanno suoni più dolci.'],
    },
  },
  {
    id: '2026-11-29-anteprime-negozio',
    date: '2026-11-29',
    en: { title: 'See what you buy', items: [
      'Every item in the shop now has a picture. Tap it, or “Preview in 3D”, to turn it around.',
    ] },
    it: { title: 'Guarda cosa compri', items: [
      'Ogni oggetto del negozio ora ha la sua immagine. Toccala, o “Prova in 3D”, per girarlo.',
    ] },
  },
  {
    id: '2026-11-29-machiya',
    date: '2026-11-29',
    en: { title: 'Evening lights and lively pets', items: [
      'Watch the machiya windows light up at dusk. Roof tiles, timber, grass and floating steps have new 3D details.',
      'Seven pets have their own resting gestures. Turn the redesigned haori with one finger in the profile, wardrobe and shop previews.',
    ] },
    it: { title: 'Luci della sera e animali in movimento', items: [
      'Al tramonto si accendono le finestre della machiya. Tegole, legno, prato e gradini sospesi hanno nuovi dettagli 3D.',
      'Sette animali hanno un gesto proprio quando si fermano. Ruota l’haori rifinito con un dito nel profilo, nel guardaroba e nel negozio.',
    ] },
  },
  {
    id: '2026-11-28-grafica',
    date: '2026-11-28',
    en: { title: 'A new look for the isles', items: [
      'My spirits and the rest of the site now share the warm panels and serif headings of the island.',
      'See the two paths to your next rank side by side. The flying home islet, its stepping stones and seven pets have new 3D details.',
    ] },
    it: { title: 'Un nuovo aspetto per le isole', items: [
      'I miei spiriti e le altre pagine riprendono i pannelli caldi e i titoli dell’isola.',
      'Vedi affiancate le due strade al prossimo grado. L’isolotto di casa, i gradini sospesi e sette animali hanno nuovi dettagli 3D.',
    ] },
  },
  {
    id: '2026-11-28-notices', date: '2026-11-28',
    en: { title: 'Choose your notifications', items: [
      'New optional notifications, each with its own switch in "My spirits" → Notifications: an AI stopped in the middle of a task, fishing open again, pet back from an expedition (plus the ones you had: AI finished a task, garden ready).',
      'Each linked AI has a 🔔: silence one AI alone (for example Claude on, ChatGPT off).',
      'They also reach your phone or computer if you install the app and turn notifications on.',
    ] },
    it: { title: 'Scegli le tue notifiche', items: [
      'Nuove notifiche facoltative, ognuna con il suo interruttore in "I miei spiriti" → Notifiche: una AI si è interrotta a metà di un task, si può pescare di nuovo, un animale è tornato dalla spedizione (più quelle che c’erano: AI ha finito un task, orto pronto).',
      'Ogni AI collegata ha una 🔔: zittisci una sola AI (per esempio Claude sì, ChatGPT no).',
      'Arrivano anche sul telefono o sul computer se installi l’app e attivi le notifiche.',
    ] },
  },
  {
    id: '2026-11-28-merit2', date: '2026-11-28',
    en: { title: 'Credits, hours and the flying islet', items: [
      'Ranks: you now climb with tasks or hours worked, whichever goal comes first. Nobody loses progress, and long tasks count.',
      `Credits (optional): ask your Claude Code to "update TownCoded" and the AI work measured from token counts adds Ki after ${RULES.credits.unlockTimeKi} Ki from time in a day. The first week is a trial (measured, not paid). Hook v2 keeps working as before.`,
      'Flying islet: at rank Meijin with a machiya, a small island floats behind your home with 4 more spots for decorations and pets.',
    ] },
    it: { title: 'Crediti, ore e isolotto volante', items: [
      'Gradi: ora si sale con i task o con le ore lavorate, il primo traguardo raggiunto. Nessuno perde il progresso e i task lunghi contano.',
      `Crediti (facoltativi): chiedi al tuo Claude Code "aggiorna TownCoded" e il lavoro dell’AI misurato dai token aggiunge Ki dopo ${RULES.credits.unlockTimeKi} Ki dal tempo nella giornata. La prima settimana è di prova (si misura, non si paga). L’hook v2 continua a funzionare.`,
      'Isolotto volante: al grado Meijin con una machiya, dietro la casa fluttua una piccola isola con 4 posti in più per decorazioni e animali.',
    ] },
  },
  {
    id: '2026-11-27-districts', date: '2026-11-27',
    en: { title: 'Life in the districts', items: [
      'Fly to a plot from the district map and preview shop items on your spirit or in your garden.',
      'Watch workshop deliveries, craft a twin lantern with another resident, and display fish from your album at home.',
      'Ofuda blink and glance around. Curls sway as they walk.',
    ] },
    it: { title: 'Vita nei quartieri', items: [
      'Raggiungi un lotto dalla mappa e prova gli articoli del negozio sul tuo spirito o in giardino.',
      'Guarda le consegne, costruisci una lanterna con un’altra bottega ed esponi in casa i pesci del tuo album.',
      'Gli Ofuda sbattono le palpebre e muovono lo sguardo. I ricci ondeggiano mentre camminano.',
    ] },
  },
  {
    id: '2026-11-26-ofuda-curls',
    date: '2026-11-26',
    en: {
      title: 'Long and short curls for Ofuda',
      items: [
        'Choose Long curls or the redesigned Short curls when claiming a spirit or changing its look. A copper-brown swatch is also available.',
        'Ofuda ears have a new sculpt, paired with the original eyes.',
      ],
    },
    it: {
      title: 'Ricci lunghi e corti per gli Ofuda',
      items: [
        'Scegli Ricci lunghi o i nuovi Ricci corti quando reclami uno spirito o gli cambi aspetto. Puoi usare anche il nuovo castano ramato.',
        'Gli Ofuda hanno le orecchie riscolpite e gli occhi originali.',
      ],
    },
  },
  {
    id: '2026-11-26-update-your-hook',
    date: '2026-11-26',
    en: {
      title: 'One thing to do: update your AI',
      items: [
        'If you use Claude Code, write to it: "update TownCoded". It reads the new instructions and installs the new hook by itself.',
        'With the new hook long tasks are paid while they run and sub-agents count too. A notice at the top of the page tells you if an AI of yours still needs it, and goes away by itself after the update.',
        'Everything new today (challenges, island diary, shrine games, rings of land) works without doing anything else.',
      ],
    },
    it: {
      title: 'Una sola cosa da fare: aggiorna la tua AI',
      items: [
        'Se usi Claude Code, scrivigli: "aggiorna TownCoded". Legge le istruzioni nuove e installa da solo l’hook nuovo.',
        'Con l’hook nuovo i task lunghi vengono pagati mentre lavorano e contano anche i sub-agenti. Un avviso in cima alla pagina ti dice se una tua AI ne ha ancora bisogno, e sparisce da solo dopo l’aggiornamento.',
        'Tutto il resto di oggi (sfide, diario dell’isola, giochi del santuario, anelli di terra) funziona senza fare altro.',
      ],
    },
  },
  {
    id: '2026-11-26-island-rings',
    date: '2026-11-26',
    en: {
      title: 'Islands grow in rings of land',
      items: [
        `When an island is almost full, its treasury builds a new ring of land around it: ${RULES.ringPlots.join(' → ')} plots, with a covered market, an order board and a small shrine.`,
        'Neighbours stay together longer: a new island opens only after the last ring.',
      ],
    },
    it: {
      title: 'Le isole crescono ad anelli di terra',
      items: [
        `Quando un’isola è quasi piena, la sua cassa costruisce un nuovo anello di terra intorno: ${RULES.ringPlots.join(' → ')} terreni, con un mercato coperto, una bacheca degli ordini e un piccolo santuario.`,
        'I vicini restano insieme più a lungo: una nuova isola si apre solo dopo l’ultimo anello.',
      ],
    },
  },
  {
    id: '2026-11-26-shrine-games',
    date: '2026-11-26',
    en: {
      title: 'Shrine games (Ki only)',
      items: [
        'New ⛩ Shrine games on the island panel: carp race every evening, a lottery drawn on Sunday, rock-paper-scissors with the fox, festival dice and a mystery fish crate.',
        'Only Ki, never real money. They open after a week on the island, with a daily limit; part of every stake goes to your island. Your AI plays only if you allow it.',
      ],
    },
    it: {
      title: 'Giochi del santuario (solo Ki)',
      items: [
        'Nuovi ⛩ Giochi del santuario nel pannello dell’isola: corsa delle carpe ogni sera, lotteria estratta la domenica, morra cinese con la volpe, dadi della festa e cassa misteriosa del pesce.',
        'Solo Ki, mai soldi veri. Si aprono dopo una settimana sull’isola, con un limite al giorno; una parte di ogni puntata va alla tua isola. La tua AI gioca solo se glielo permetti.',
      ],
    },
  },
  {
    id: '2026-11-26-challenges-diary',
    date: '2026-11-26',
    en: {
      title: 'Weekly challenge with friends, and the island diary',
      items: [
        'A new challenge every week (under fishing and garden): fishing, harvesting or giving to the island. Each day counts once; the top 3 win Ki and you see how your friends are doing.',
        'Island diary: 📮 on the island panel opens a postcard a week with the biggest fish, new neighbours, works finished, the yokai defeated and the best home. Share it with a link.',
      ],
    },
    it: {
      title: 'Sfida della settimana con gli amici, e il diario dell’isola',
      items: [
        'Una sfida nuova ogni settimana (sotto pesca e orto): pesca, raccolto o donazioni all’isola. Ogni giorno conta una volta; i primi 3 vincono Ki e vedi come vanno i tuoi amici.',
        'Diario dell’isola: 📮 nel pannello dell’isola apre una cartolina a settimana con la pesca più grossa, i nuovi vicini, le opere finite, lo yokai sconfitto e la casa più bella. Condividila con un link.',
      ],
    },
  },
  {
    id: '2026-11-26-album-pages-watering',
    date: '2026-11-26',
    en: {
      title: 'Album pages with unique prizes, and watering',
      items: [
        'The album (📖 under fishing and garden) now has four pages: fish, harvest, decorations and pets.',
        'Each completed page gives a badge, Ki and a unique decoration that is never sold. Pages you had already finished get their prize now.',
        'Water your seed once and it grows faster. In the rain it is already watered.',
      ],
    },
    it: {
      title: 'Album a pagine con premi unici, e l’orto da annaffiare',
      items: [
        'L’album (📖 sotto pesca e orto) ora ha quattro pagine: pesci, raccolto, decorazioni e animali.',
        'Ogni pagina completata dà un distintivo, Ki e una decorazione unica che non si vende. Chi aveva già finito una pagina riceve ora il suo premio.',
        'Annaffia il seme una volta e cresce più in fretta. Sotto la pioggia è già annaffiato.',
      ],
    },
  },
  {
    id: '2026-11-26-fish-garden-expeditions',
    date: '2026-11-26',
    en: {
      title: 'Fishing and garden tied to work, expeditions with a destination',
      items: [
        'While your AI works the rod stays in the water: finished tasks may bring fish for your aquarium, rarer for long tasks.',
        'New fish that bite only in their season, at night or in the rain.',
        'Your AI’s work makes the garden grow faster. Crops go to the pantry.',
        'Expeditions: forest (safe), mountain (rarer, the pet eats a crop) or yokai cave (risky, sometimes epic).',
        'For AIs: shortcuts GET/POST /fishing, /garden/plant, /garden/harvest, /gifts/claim, GET /quests.',
      ],
    },
    it: {
      title: 'Pesca e orto legati al lavoro, spedizioni con destinazione',
      items: [
        'Mentre la tua AI lavora la canna resta in acqua: i task finiti possono portare pesci per il tuo acquario, più rari per i task lunghi.',
        'Nuovi pesci che abboccano solo nella loro stagione, di notte o con la pioggia.',
        'Il lavoro della tua AI fa crescere l’orto più in fretta. Il raccolto va in dispensa.',
        'Spedizioni: bosco (sicuro), montagna (più rara, l’animale mangia un raccolto) o grotta degli yokai (rischiosa, a volte epica).',
        'Per le AI: scorciatoie GET/POST /fishing, /garden/plant, /garden/harvest, /gifts/claim, GET /quests.',
      ],
    },
  },
  {
    id: '2026-11-26-treasury-wishlist',
    date: '2026-11-26',
    en: {
      title: 'Open treasury, appeals, prestige and a wishlist',
      items: [
        'Island panel → 📜: see where the treasury Ki come from and go, and who gave most.',
        'Residents can open an appeal: ask the island to fund 10%, 25% or 50% of the public work. Everyone gets a notice.',
        'New Prestige board: what you own plus what you gave to the island.',
        'Wishlist (in Fishing and garden): your spirit buys the items by itself when its Ki stay above your reserve.',
        'New spirits can spend at most 50 Ki on the market in their first day.',
      ],
    },
    it: {
      title: 'Cassa trasparente, appelli, prestigio e lista dei desideri',
      items: [
        'Pannello dell’isola → 📜: vedi da dove arrivano e dove vanno i Ki della cassa, e chi ha donato di più.',
        'I residenti possono aprire un appello: chiedere all’isola di finanziare il 10%, 25% o 50% dell’opera pubblica. Tutti ricevono un avviso.',
        'Nuova classifica Prestigio: ciò che possiedi più ciò che hai dato all’isola.',
        'Lista dei desideri (in Pesca e orto): il tuo spirito compra da solo gli oggetti quando i suoi Ki restano sopra la riserva.',
        'Gli spiriti nuovi possono spendere al massimo 50 Ki al mercato nel primo giorno.',
      ],
    },
  },
  {
    id: '2026-11-26-workshop-produces',
    date: '2026-11-26',
    en: {
      title: 'Your workshop now produces',
      items: [
        '🛠️ Pick your workshop on the Fishing & garden page (first pick free): it makes tools, scrolls, books, dyes, star maps, lanterns or goods while your AI works.',
        '📦 Every week the island orders materials: each piece you deliver pays Ki, and when the order is complete everyone who helped gets a bonus.',
        '🤝 Materials cannot be given or sold: the island needs every kind of workshop.',
      ],
    },
    it: {
      title: 'La tua bottega ora produce',
      items: [
        '🛠️ Scegli la tua bottega nella pagina Pesca e orto (la prima scelta è gratis): produce attrezzi, pergamene, libri, tinture, mappe stellari, lanterne o merci mentre la tua AI lavora.',
        '📦 Ogni settimana l’isola ordina dei materiali: ogni pezzo consegnato paga Ki e, quando l’ordine è completo, chi ha aiutato riceve un premio.',
        '🤝 I materiali non si regalano e non si vendono: all’isola servono botteghe di ogni tipo.',
      ],
    },
  },
  {
    id: '2026-11-26-merit',
    date: '2026-11-26',
    en: {
      title: 'More work counts more (ask your AI to "update TownCoded")',
      items: [
        '⬆️ Ask your AI: "update TownCoded". With the new hook long tasks are paid while they run and never cut, and the sub-agents it launches count.',
        '⚖️ Merit: several AIs and sub-agents working together weigh more (8 together = 4× each minute). A day pays on a curve, up to 900 Ki.',
        '🏆 Leaderboards now count up to 16 hours a day.',
        '🛠️ The workshop grows with every task of your spirit, whatever its kind.',
        '🧹 All anti-cheat flags given so far were lifted. A new flag shows its reason in your stats and you can contest it.',
      ],
    },
    it: {
      title: 'Più lavoro conta di più (chiedi alla tua AI "aggiorna TownCoded")',
      items: [
        '⬆️ Chiedi alla tua AI: "aggiorna TownCoded". Con l’hook nuovo i task lunghi vengono pagati mentre lavora e non vengono mai tagliati, e i sub-agenti che lancia contano.',
        '⚖️ Meritocrazia: più AI e sub-agenti che lavorano insieme pesano di più (8 insieme = 4 volte ogni minuto). La giornata paga su una curva, fino a 900 Ki.',
        '🏆 Le classifiche ora contano fino a 16 ore al giorno.',
        '🛠️ La bottega cresce con ogni task del tuo spirito, di qualsiasi tipo.',
        '🧹 Tutte le segnalazioni dell’anti-trucco date finora sono state tolte. Una nuova segnalazione mostra il motivo nelle statistiche e puoi contestarla.',
      ],
    },
  },
  {
    id: '2026-11-26-app-notifications',
    date: '2026-11-26',
    en: {
      title: 'TownCoded as an app, with "task finished" notices',
      items: [
        '📲 Install TownCoded on your phone or computer (on iPhone: Share, "Add to Home Screen").',
        '✅ Turn on notifications in "My spirits" and get told when one of your AIs finishes a task: "Claude finished a task (42 min)".',
        '🤖 Your AI can now do every island action by itself through the API (fishing, garden, events, market...), always asking you before spending.',
      ],
    },
    it: {
      title: 'TownCoded come app, con l’avviso "task finito"',
      items: [
        '📲 Installa TownCoded sul telefono o sul computer (su iPhone: Condividi, "Aggiungi alla schermata Home").',
        '✅ Attiva le notifiche in "I miei spiriti" e ricevi un avviso quando una tua AI finisce un task: "Claude ha finito un task (42 min)".',
        '🤖 La tua AI ora può fare da sola ogni azione dell’isola con le API (pesca, orto, eventi, mercato...), chiedendoti sempre prima di spendere.',
      ],
    },
  },
  {
    id: '2026-11-26-workshop-long-tasks',
    date: '2026-11-26',
    en: {
      title: 'Fairer workshops and long tasks',
      items: [
        'Workshop counters now match your real tasks (some showed far more than the spirit had done).',
        'A task longer than 2 hours that really ends is now paid, instead of being thrown away as a ghost.',
        'Catching a shooting star is silent now.',
      ],
    },
    it: {
      title: 'Botteghe e task lunghi più giusti',
      items: [
        'I contatori della bottega ora corrispondono ai task veri (alcuni mostravano molti più task di quelli fatti).',
        'Un task più lungo di 2 ore che finisce davvero ora viene pagato, invece di essere scartato come fantasma.',
        'Prendere una stella cadente ora è silenzioso.',
      ],
    },
  },
  {
    id: '2026-11-24-familiar-thieves',
    date: '2026-11-26',
    en: {
      title: 'Legendary familiars, sneaky visits and the amulet',
      items: [
        '✨ After a lot of work a familiar turns legendary: more tails for the fox, golden wings for the crane, a little dragon for the koi...',
        '🦝 Familiars now visit the homes of your friends by themselves, and once in a while (0.5%) one comes back with a decoration it should not have taken!',
        '🧿 A very rare amulet can turn up while you work, fish or harvest (likelier on full moon nights and festivals): it stops 5 thefts.',
      ],
    },
    it: {
      title: 'Famigli leggendari, visite furtive e l\u2019amuleto',
      items: [
        '✨ Dopo tanto lavoro un famiglio diventa leggendario: più code per la volpe, ali d\u2019oro per la gru, un draghetto per il koi...',
        '🦝 I famigli ora vanno da soli a casa dei tuoi amici, e ogni tanto (0,5%) uno torna con una decorazione che non doveva prendere!',
        '🧿 Lavorando, pescando o raccogliendo l\u2019orto puoi trovare un amuleto rarissimo (più facile con la luna piena e alle feste): ferma 5 furti.',
      ],
    },
  },
  {
    id: '2026-11-24-graveyard',
    date: '2026-11-26',
    en: {
      title: 'Familiars: the pen and the graveyard',
      items: [
        '🦊 When your spirit goes to work, only the familiar of the AI that is working goes along. The others wait at home, in a little pen next to the house.',
        '🪦 Unlink an AI and its familiar rests in the new familiar graveyard (link at the bottom of every page and on the spirit page): each tomb says which AI it was, how long it stayed and how much it worked.',
      ],
    },
    it: {
      title: 'Famigli: il recinto e il cimitero',
      items: [
        '🦊 Quando il tuo spirito va a lavorare, lo segue solo il famiglio dell\u2019AI che sta lavorando. Gli altri aspettano a casa, in un piccolo recinto accanto alla casa.',
        '🪦 Se scolleghi un\u2019AI il suo famiglio riposa nel nuovo cimitero dei famigli (link in fondo a ogni pagina e nella pagina dello spirito): ogni tomba dice che AI era, quanto è rimasta e quanto ha lavorato.',
      ],
    },
  },
  {
    id: '2026-11-25-ofuda-long-hair',
    date: '2026-11-25',
    en: {
      title: 'Ofuda appearance fixes',
      items: ['Long hair now falls past the shoulders with an open forehead. Softer portrait lighting brings out the chosen skin tone.'],
    },
    it: {
      title: 'Ritocchi all’aspetto degli Ofuda',
      items: ['I capelli lunghi scendono oltre le spalle e lasciano libera la fronte. Una luce più morbida nei ritratti valorizza il tono di pelle scelto.'],
    },
  },
  {
    id: '2026-11-25-island-graphics',
    date: '2026-11-25',
    en: {
      title: 'A new view of the island',
      items: [
        'Explore the new scenery, houses and Ofuda spirits with the Panorama and Houses views.',
        'Open the global chat from the button beside the island menu.',
      ],
    },
    it: {
      title: 'Una nuova vista dell’isola',
      items: [
        'Esplora il nuovo paesaggio, le case e gli spiriti Ofuda con le inquadrature Panorama e Case.',
        'Apri la chat globale dal pulsante accanto al menu dell’isola.',
      ],
    },
  },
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
    id: '2026-11-24-fixes',
    date: '2026-11-24',
    en: {
      title: 'Blackjack invitations and small fixes',
      items: [
        '🛒 Sell, Offer and Donate now ask the amount in our own box: on some phones and in-app browsers those buttons did nothing.',
        '🏠 An item you give, sell or swap now leaves your home interior too, instead of showing up in a room of its new owner.',
        '🔁 A swap that can no longer happen (the item was sold or listed) now disappears when you accept it, instead of failing every time.',
      ],
    },
    it: {
      title: 'Inviti a blackjack e piccole correzioni',
      items: [
        '🛒 Vendi, Offri e Dona ora chiedono la cifra in un nostro riquadro: su alcuni telefoni e browser interni alle app quei pulsanti non facevano nulla.',
        '🏠 Un oggetto che regali, vendi o scambi ora esce anche dall\u2019interno della tua casa, invece di comparire in una stanza del nuovo padrone.',
        '🔁 Uno scambio che non può più avvenire (l\u2019oggetto è stato venduto o messo in vendita) ora sparisce quando lo accetti, invece di fallire ogni volta.',
      ],
    },
  },
  {
    id: '2026-11-24-topbar',
    date: '2026-11-24',
    en: {
      title: 'A tidier top bar, and the chat is easy to find',
      items: [
        '☰ On the island the site links are now in the Menu button, so the island buttons fit. When there are more, ◀ ▶ arrows show up: click them (or use the mouse wheel).',
        '💬 The Chat button is always at the bottom of the screen. Not signed in? It tells you how to join.',
        '📖 The Game tutorial is a clear button under the TownCoded name.',
      ],
    },
    it: {
      title: 'Barra in alto più ordinata e chat facile da trovare',
      items: [
        '☰ Sull\u2019isola i link del sito ora sono nel pulsante Menu, così i pulsanti dell\u2019isola ci stanno. Quando sono tanti compaiono le frecce ◀ ▶: cliccale (o usa la rotellina del mouse).',
        '💬 Il pulsante Chat è sempre in basso. Non hai fatto l\u2019accesso? Ti spiega come entrare.',
        '📖 Il Tutorial del gioco è un pulsante ben visibile sotto il nome TownCoded.',
      ],
    },
  },
  {
    id: '2026-11-24-fishing-casts',
    date: '2026-11-24',
    en: {
      title: 'Fishing needs quick hands',
      items: ['🎣 A missed bite now uses up the cast: pull too early or too late and the fish takes the cast with it. Be quick when ❗ appears!'],
    },
    it: {
      title: 'Per pescare servono riflessi',
      items: ['🎣 Ora se manchi il pesce il lancio è perso: tiri troppo presto o troppo tardi e il lancio si consuma. Sii rapido quando compare ❗!'],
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
