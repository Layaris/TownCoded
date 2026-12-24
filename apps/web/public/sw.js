// TownCoded service worker: makes the site installable as an app and shows the optional notifications.
// Pushes arrive empty; we fetch the latest unread notice from our own site, so nothing personal travels
// through the push services. The page registers this file as /sw.js?lang=it|en to pick the language.
const LANG = new URL(self.location.href).searchParams.get('lang') === 'it' ? 'it' : 'en';

const AI = { claude: 'Claude', chatgpt: 'ChatGPT', codex: 'Codex', gemini: 'Gemini', grok: 'Grok', copilot: 'Copilot', mistral: 'Mistral', deepseek: 'DeepSeek', llama: 'Llama', other: 'AI' };
const aiName = (d) => (d.ai ? String(d.ai) : AI[d.model] || (LANG === 'it' ? 'La tua AI' : 'Your AI'));

// Every notice of the game, as [title, words]: the same types as `inbox.types` in src/words (a test compares them), without the names of the things,
// that this small file does not know: the site tells them.
const plus = (d, and) => (Number(d.ki) ? `${and}${d.ki} Ki` : '');
const TEXT = {
  en: {
    task_done: (d) => [`✅ ${aiName(d)} finished a task`, `${d.name} · ${d.minutes} min of work`],
    task_stopped: (d) => [`⚠️ ${aiName(d)} stopped`, `${d.name} · silent for ${d.quiet} min, mid-task`],
    hook_update: (d) => ['🆕 New hook', `Ask your AI to "update TownCoded": it pays more of the work of ${d.name}.`],
    rank_up: (d) => ['⭐ New rank', `${d.name} rose to a new rank!`],
    islet: (d) => ['🏝️ An islet', `A small islet floats next to the home of ${d.name}.`],
    badge: (d) => ['🏅 New badge', `${d.name} earned a badge.`],
    raid_win: (d) => ['👹 Yokai defeated', `${d.name} helped${d.reward ? `: +${d.reward} Ki` : ''}.`],
    quest: (d) => ['🎯 Mission done', `${d.name}: +${d.reward} Ki.`],
    quest_week: (d) => ['🎁 Weekly missions', `${d.name} completed ${d.done}: +${d.ki} Ki.`],
    quest_month: (d) => ['🗓️ Missions of the month', `${d.name}: ${d.weeks} full weeks, +${d.ki} Ki.`],
    consistency: (d) => ['📅 Active week', `${d.name}: ${d.days} active days, +${d.reward} Ki.`],
    gift: (d) => ['🎁 A present', `${d.from} gave ${d.name} ${d.ki ? `${d.ki} Ki` : 'something'}.`],
    visit: (d) => ['👋 A visit', `${d.from} came to see ${d.name}.`],
    friend_here: (d) => ['👋 A friend is here', `${d.name} is walking on your isle right now.`],
    guestbook: (d) => ['📖 Guestbook', `${d.from} left a sticker at the home of ${d.name}.`],
    kitten_found: (d) => ['🐱 Kitten found', `${d.name} found the kitten hidden in your home.`],
    course_beaten: (d) => ['🚩 Record beaten', `${d.name} was faster than you on the course of ${d.builder}.`],
    garden_ready: (d) => ['🥕 Garden ready', `${d.name}'s garden can be harvested.`],
    fish_ready: (d) => ['🎣 Fishing is open', `${d.name} can fish again (${d.left} casts left today).`],
    work_catch: (d) => ['🎏 A new fish', `${d.name} caught it while working.`],
    album_page: (d) => ['📖 Album page complete', `${d.name} received a unique decoration.`],
    expedition_ready: (d) => ['🧭 Back from the expedition', `${d.name}'s pet is home with a find.`],
    mount_hatched: (d) => ['🥚 The egg hatched', `${d.name} has a new mount.`],
    mount_grown: (d) => ['🐾 Your mount has grown', `Go and see it in the stable of ${d.name}.`],
    koi_found: (d) => ['🥚 A very rare egg', `${d.name} caught the egg of the flying koi.`],
    feather_found: (d) => ['🪶 A tengu feather', `${d.name} found one: very rare.`],
    cloud_found: (d) => ['☁️ The flying cloud', `${d.name} found it: very rare.`],
    amulet_found: (d) => ['🧿 An amulet', `${d.name} found one: it stops ${d.charges} thefts.`],
    amulet_saved: (d) => ['🧿 Theft stopped', `The amulet of ${d.name} stopped the familiar of ${d.from}.`],
    live_catch: (d) => ['🎣 A legend', `${d.name} pulled it out of the waterfall.`],
    treasure: (d) => ['🗝️ Treasure found', `${d.name} found the treasure of the day.`],
    game_night: (d) => ['🎉 Game night soon', `In ${d.minutes} minutes a surprise game on the island, with double tokens.`],
    isle_champion: (d) => ['👑 Champion of the week', `${d.name} wears the crown of the island games.`],
    isle_statue: (d) => ['🏆 A statue for you', `${d.name} won the games of the month.`],
    path_season: () => ['🎁 Season over', 'The prizes of the path you had not collected are yours.'],
    offer: (d) => ['💰 An offer', `${d.from} offers ${d.price} Ki to ${d.name}.`],
    offer_accepted: (d) => ['💰 Offer accepted', `${d.name} bought it for ${d.price} Ki.`],
    offer_declined: (d) => ['💰 Offer declined', `The ${d.price} Ki of ${d.name} were not enough.`],
    sold: (d) => ['💰 Sold', `${d.name} sold something for ${d.price} Ki.`],
    wishlist_bought: (d) => ['⭐ From the wishlist', `${d.name} bought something for ${d.price} Ki.`],
    swap: (d) => ['🔁 A swap', `${d.from} proposes one to ${d.name}.`],
    swap_accepted: (d) => ['🔁 Swap done', `${d.to} accepted the swap with ${d.name}.`],
    swap_declined: (d) => ['🔁 Swap declined', `${d.to} said no to ${d.name}.`],
    home_built: (d) => ['🏠 The home is ready', `The new home of ${d.name} is built.`],
    home_part_built: (d) => ['🏯 A new room', `The home of ${d.name} has one more.`],
    best_home: (d) => ['🏡 Home of the week', `${d.name} has the most beautiful one (${d.votes} votes).`],
    workshop: (d) => ['🛠️ Workshop', `The one of ${d.name} reached level ${d.level}.`],
    order_done: (d) => ['📦 Island order complete', `${d.name} receives ${d.ki} Ki.`],
    lantern_pair: (d) => ['🏮 Twin lantern', `${d.with} completed it with ${d.name}.`],
    lantern_solo: (d) => ['🏮 Twin lantern', `${d.name} finished it alone.`],
    attacked: (d) => (Number(d.ki) ? ['🗡️ Attacked', `${d.from} took ${d.ki} Ki from ${d.name}.`] : ['🛡️ Attack stopped', `${d.from} tried with ${d.name} and failed.`]),
    familiar_legend: (d) => ['✨ Legendary familiar', `One of ${d.name} reached its last form.`],
    familiar_theft: (d) => ['🦝 A theft', `The familiar of ${d.from} took something from ${d.name}.`],
    familiar_loot: (d) => ['🦊 Your familiar is back', `It brought ${d.name} something from the home of ${d.host}.`],
    familiar_foiled: (d) => ['🧿 Your familiar was stopped', `An amulet guards the home of ${d.host}.`],
    appeal: (d) => ['📣 An appeal', `${d.name} asks the island for ${d.goal} Ki for the public work.`],
    appeal_done: (d) => ['📣 The island answered', `${d.goal} Ki given to the public work.`],
    donor_reward: (d) => ['🎁 Thank you', `${d.name} gave ${d.given} Ki to the public works: +${d.ki} Ki.`],
    diary: () => ['📮 Island postcard', 'The one of last week is ready.'],
    weekly_place: (d) => ['🏅 Leaderboard', `${d.name} finished #${d.place} last week.`],
    challenge_won: (d) => ['🏅 Challenge of the week', `${d.name} finished #${d.place}: +${d.ki} Ki.`],
    mentor_new: (d) => ['🎓 An apprentice', `${d.from} chose ${d.name} as a mentor.`],
    mentor_done: (d) => ['🎓 Well taught', `${d.apprentice} grew up: +${d.ki} Ki for ${d.name}.`],
    compensation: (d) => ['💰 Ki returned', `${d.name} received ${d.ki} Ki that a bug had held back.`],
    flagged: (d) => ['⚠️ Unusual activity', `${d.name} earns half for ${d.days} days. You can appeal on the site.`],
    unflagged: (d) => ['✅ All clear', `${d.name} earns as before.`],
    audit_alert: () => ['⚠️ Economy check', 'It found a problem: open the admin console.'],
    game_won: (d) => ['⛩ You won', `${d.name} wins ${d.ki} Ki in the shrine games.`],
    duel: (d) => ['⚔️ A challenge', `${d.from} challenges ${d.name} for ${d.stake} Ki.`],
    duel_done: (d) => ['⚔️ Challenge over', d.result === 'won' ? `${d.name} beat ${d.rival}: ${d.ki} Ki.` : d.result === 'draw' ? `${d.name} and ${d.rival} drew.` : `${d.rival} beat ${d.name}.`],
    duel_closed: (d) => ['⚔️ No challenge', `${d.ki} Ki are back with ${d.name}.`],
    fight_back: (d) => ['⚔️ Duel interrupted', `Your ${d.ki} Ki are back.`],
    bj_invite: (d) => ['🃏 Blackjack', `${d.from} invites ${d.name} for ${d.stake} Ki.`],
    bj_done: (d) => ['🃏 Blackjack', d.result === 'won' ? `${d.name} beat ${d.rival}: ${d.ki} Ki.` : d.result === 'draw' ? `${d.name} and ${d.rival} drew.` : `${d.rival} beat ${d.name}.`],
    bj_closed: (d) => ['🃏 Table closed', `${d.ki} Ki are back with ${d.name}.`],
    bj_snub: (d) => ['🃏 Table closed', `${d.name} did not answer ${d.from} in time: ${d.ki} Ki paid.`],
    clan_request: (d) => ['🎌 Clan', `${d.from} wants to join [${d.tag}].`],
    clan_role: (d) => ['🎌 A new role', `${d.name} has one in [${d.tag}].`],
    clan_mission: (d) => ['🎌 Clan mission done', `[${d.tag}]${plus(d, ` · ${d.name} +`)}`],
    clan_story: (d) => ['📜 Story of the month', `[${d.tag}] finished it: there is a present for ${d.name}.`],
    clan_level: (d) => ['🎌 The clan grows', `[${d.tag}] reached level ${d.level}.`],
    clan_building: (d) => ['🏯 Clan hall', `[${d.tag}] has a new building.`],
    clan_board: (d) => ['🎗️ Clan ranking', `[${d.tag}] finished #${d.place}${plus(d, ': +')}.`],
    clan_tourney: (d) => ['🏆 Clan tournament', `[${d.tag}] ${d.place === 1 ? 'won it' : 'reached the final'}${plus(d, ': +')}.`],
    clan_war_win: (d) => ['🎌 Clan war won', `Against [${d.vs}]${plus(d, ': +')}.`],
    clan_yokai: (d) => ['👹 A yokai on the hall', `[${d.tag}] has one hour to beat it together.`],
    clan_yokai_win: (d) => ['👹 Yokai beaten', `[${d.tag}] did it: there is a present for ${d.name}.`],
    clan_fish_cup: (d) => ['🎣 Fishing cup won', `[${d.tag}]${plus(d, ` · ${d.name} +`)}`],
    clan_fireworks: (d) => ['🎆 Night of fireworks', `[${d.tag}]: there is a present for ${d.name}.`],
    clan_merchant: (d) => ['🧳 A merchant', `He visits [${d.tag}] for one hour.`],
    clan_lottery: (d) => ['🎟 Clan lottery', `[${d.tag}]: ${d.winner} won ${d.ki} Ki.`],
    clan_birthday: (d) => ['🎂 Happy birthday', `[${d.tag}] has a memento for ${d.name}.`],
    clan_refund: (d) => ['🎌 Ki returned', `${d.name} has the ${d.ki} Ki of [${d.tag}] back.`],
    clan_swap: (d) => ['🔁 A swap in the clan', `${d.from} proposes one to ${d.name}.`],
    clan_swap_done: (d) => ['🔁 Swap done', `${d.with} accepted the swap with ${d.name}.`],
    test: ['🔔 Notifications work', 'This is the test you asked for.'],
    generic: 'Something happened on the isles.',
  },
  it: {
    task_done: (d) => [`✅ ${aiName(d)} ha finito un task`, `${d.name} · ${d.minutes} min di lavoro`],
    task_stopped: (d) => [`⚠️ ${aiName(d)} si è interrotta`, `${d.name} · in silenzio da ${d.quiet} min, a metà task`],
    hook_update: (d) => ['🆕 Hook nuovo', `Chiedi alla tua AI "aggiorna TownCoded": paga di più il lavoro di ${d.name}.`],
    rank_up: (d) => ['⭐ Nuovo grado', `${d.name} è salito di grado!`],
    islet: (d) => ['🏝️ Un isolotto', `Ora ne fluttua uno accanto alla casa di ${d.name}.`],
    badge: (d) => ['🏅 Nuovo distintivo', `${d.name} ne ha ottenuto uno.`],
    raid_win: (d) => ['👹 Yokai sconfitto', `${d.name} ha aiutato${d.reward ? `: +${d.reward} Ki` : ''}.`],
    quest: (d) => ['🎯 Missione completata', `${d.name}: +${d.reward} Ki.`],
    quest_week: (d) => ['🎁 Missioni della settimana', `${d.name} ne ha completate ${d.done}: +${d.ki} Ki.`],
    quest_month: (d) => ['🗓️ Missioni del mese', `${d.name}: ${d.weeks} settimane piene, +${d.ki} Ki.`],
    consistency: (d) => ['📅 Settimana attiva', `${d.name}: ${d.days} giorni attivi, +${d.reward} Ki.`],
    gift: (d) => ['🎁 Un regalo', `${d.from} ha regalato ${d.ki ? `${d.ki} Ki` : 'qualcosa'} a ${d.name}.`],
    visit: (d) => ['👋 Una visita', `${d.from} è venuto a trovare ${d.name}.`],
    friend_here: (d) => ['👋 Un amico è qui', `${d.name} sta camminando sulla tua isola in questo momento.`],
    guestbook: (d) => ['📖 Libro degli ospiti', `${d.from} ha lasciato un adesivo sulla casa di ${d.name}.`],
    kitten_found: (d) => ['🐱 Gattino trovato', `${d.name} ha trovato quello nascosto in casa tua.`],
    course_beaten: (d) => ['🚩 Record battuto', `${d.name} è stato più veloce di te sul percorso di ${d.builder}.`],
    garden_ready: (d) => ['🥕 Orto pronto', `L'orto di ${d.name} si può raccogliere.`],
    fish_ready: (d) => ['🎣 Si può pescare', `${d.name} può pescare di nuovo (oggi restano ${d.left} lanci).`],
    work_catch: (d) => ['🎏 Un pesce nuovo', `${d.name} l'ha pescato mentre lavorava.`],
    album_page: (d) => ["📖 Pagina dell'album completa", `${d.name} ha ricevuto una decorazione unica.`],
    expedition_ready: (d) => ['🧭 Tornato dalla spedizione', `L'animale di ${d.name} è a casa con una sorpresa.`],
    mount_hatched: (d) => ["🥚 L'uovo si è schiuso", `${d.name} ha una nuova cavalcatura.`],
    mount_grown: (d) => ['🐾 La cavalcatura è cresciuta', `Vai a vederla nella stalla di ${d.name}.`],
    koi_found: (d) => ['🥚 Un uovo rarissimo', `${d.name} ha pescato quello della Koi volante.`],
    feather_found: (d) => ['🪶 Una Piuma di tengu', `${d.name} ne ha trovata una: è rarissima.`],
    cloud_found: (d) => ['☁️ La Nuvola volante', `${d.name} l'ha trovata: è rarissima.`],
    amulet_found: (d) => ['🧿 Un amuleto', `${d.name} ne ha trovato uno: ferma ${d.charges} furti.`],
    amulet_saved: (d) => ['🧿 Furto fermato', `L'amuleto di ${d.name} ha fermato il famiglio di ${d.from}.`],
    live_catch: (d) => ['🎣 Una leggenda', `${d.name} l'ha tirata fuori dalla cascata.`],
    treasure: (d) => ['🗝️ Tesoro trovato', `${d.name} ha scoperto quello di oggi.`],
    game_night: (d) => ['🎉 Tra poco serata giochi', `Tra ${d.minutes} minuti un gioco a sorpresa sull'isola, con gettoni doppi.`],
    isle_champion: (d) => ['👑 Campione della settimana', `${d.name} porta la corona dei giochi dell'isola.`],
    isle_statue: (d) => ['🏆 Una statua per te', `${d.name} ha vinto i giochi del mese.`],
    path_season: () => ['🎁 Stagione finita', 'I premi del percorso che non avevi ritirato sono tuoi.'],
    offer: (d) => ["💰 Un'offerta", `${d.from} offre ${d.price} Ki a ${d.name}.`],
    offer_accepted: (d) => ['💰 Offerta accettata', `${d.name} ha comprato a ${d.price} Ki.`],
    offer_declined: (d) => ['💰 Offerta rifiutata', `I ${d.price} Ki di ${d.name} non sono bastati.`],
    sold: (d) => ['💰 Venduto', `${d.name} ha venduto un oggetto a ${d.price} Ki.`],
    wishlist_bought: (d) => ['⭐ Dalla lista dei desideri', `${d.name} ha comprato un oggetto a ${d.price} Ki.`],
    swap: (d) => ['🔁 Uno scambio', `${d.from} ne propone uno a ${d.name}.`],
    swap_accepted: (d) => ['🔁 Scambio fatto', `${d.to} ha accettato quello di ${d.name}.`],
    swap_declined: (d) => ['🔁 Scambio rifiutato', `${d.to} ha detto no a ${d.name}.`],
    home_built: (d) => ['🏠 La casa è pronta', `Il cantiere di ${d.name} è finito.`],
    home_part_built: (d) => ['🏯 Una stanza nuova', `La casa di ${d.name} ne ha una in più.`],
    best_home: (d) => ['🏡 Casa della settimana', `${d.name} ha la più bella (${d.votes} voti).`],
    workshop: (d) => ['🛠️ Bottega', `Quella di ${d.name} è salita al livello ${d.level}.`],
    order_done: (d) => ["📦 Ordine dell'isola completo", `${d.name} riceve ${d.ki} Ki.`],
    lantern_pair: (d) => ['🏮 Lanterna gemella', `${d.with} l'ha completata con ${d.name}.`],
    lantern_solo: (d) => ['🏮 Lanterna gemella', `${d.name} l'ha finita da solo.`],
    attacked: (d) => (Number(d.ki) ? ['🗡️ Un attacco', `${d.from} ha preso ${d.ki} Ki a ${d.name}.`] : ['🛡️ Attacco respinto', `${d.from} ci ha provato con ${d.name} e ha fallito.`]),
    familiar_legend: (d) => ['✨ Famiglio leggendario', `Uno di ${d.name} ha raggiunto la sua ultima forma.`],
    familiar_theft: (d) => ['🦝 Un furto', `Il famiglio di ${d.from} ha portato via qualcosa a ${d.name}.`],
    familiar_loot: (d) => ['🦊 Il famiglio è tornato', `Ha portato a ${d.name} qualcosa da casa di ${d.host}.`],
    familiar_foiled: (d) => ['🧿 Famiglio fermato', `Un amuleto protegge la casa di ${d.host}.`],
    appeal: (d) => ['📣 Un appello', `${d.name} chiede all'isola ${d.goal} Ki per l'opera pubblica.`],
    appeal_done: (d) => ["📣 L'isola ha risposto", `${d.goal} Ki donati all'opera pubblica.`],
    donor_reward: (d) => ['🎁 Grazie', `${d.name} ha donato ${d.given} Ki alle opere pubbliche: +${d.ki} Ki.`],
    diary: () => ["📮 Cartolina dell'isola", 'Quella della settimana scorsa è pronta.'],
    weekly_place: (d) => ['🏅 Classifica', `${d.name} è arrivato ${d.place}° la settimana scorsa.`],
    challenge_won: (d) => ['🏅 Sfida della settimana', `${d.name} è arrivato ${d.place}°: +${d.ki} Ki.`],
    mentor_new: (d) => ['🎓 Un allievo', `${d.from} ha scelto ${d.name} come maestro.`],
    mentor_done: (d) => ['🎓 Bravo maestro', `${d.apprentice} è cresciuto: +${d.ki} Ki per ${d.name}.`],
    compensation: (d) => ['💰 Ki restituiti', `${d.name} ha ricevuto ${d.ki} Ki che un bug aveva trattenuto.`],
    flagged: (d) => ['⚠️ Attività insolita', `${d.name} guadagna la metà per ${d.days} giorni. Puoi contestarlo sul sito.`],
    unflagged: (d) => ['✅ Tutto a posto', `${d.name} guadagna come prima.`],
    audit_alert: () => ["⚠️ Controllo dell'economia", 'Ha trovato un problema: apri la console admin.'],
    game_won: (d) => ['⛩ Hai vinto', `${d.name} vince ${d.ki} Ki nei giochi del santuario.`],
    duel: (d) => ['⚔️ Una sfida', `${d.from} sfida ${d.name} per ${d.stake} Ki.`],
    duel_done: (d) => ['⚔️ Sfida finita', d.result === 'won' ? `${d.name} ha battuto ${d.rival}: ${d.ki} Ki.` : d.result === 'draw' ? `${d.name} e ${d.rival} hanno pareggiato.` : `${d.rival} ha battuto ${d.name}.`],
    duel_closed: (d) => ['⚔️ Sfida annullata', `Tornano ${d.ki} Ki a ${d.name}.`],
    fight_back: (d) => ['⚔️ Duello interrotto', `I tuoi ${d.ki} Ki sono tornati.`],
    bj_invite: (d) => ['🃏 Blackjack', `${d.from} invita ${d.name} per ${d.stake} Ki.`],
    bj_done: (d) => ['🃏 Blackjack', d.result === 'won' ? `${d.name} ha battuto ${d.rival}: ${d.ki} Ki.` : d.result === 'draw' ? `${d.name} e ${d.rival} hanno pareggiato.` : `${d.rival} ha battuto ${d.name}.`],
    bj_closed: (d) => ['🃏 Tavolo chiuso', `Tornano ${d.ki} Ki a ${d.name}.`],
    bj_snub: (d) => ['🃏 Tavolo chiuso', `${d.name} non ha risposto in tempo a ${d.from}: pagati ${d.ki} Ki.`],
    clan_request: (d) => ['🎌 Clan', `${d.from} vuole entrare in [${d.tag}].`],
    clan_role: (d) => ['🎌 Un ruolo nuovo', `${d.name} ne ha uno in [${d.tag}].`],
    clan_mission: (d) => ['🎌 Missione di clan completata', `[${d.tag}]${plus(d, ` · ${d.name} +`)}`],
    clan_story: (d) => ['📜 Storia del mese', `[${d.tag}] l'ha finita: c'è un regalo per ${d.name}.`],
    clan_level: (d) => ['🎌 Il clan cresce', `[${d.tag}] è salito al livello ${d.level}.`],
    clan_building: (d) => ['🏯 Sala del clan', `[${d.tag}] ha un nuovo edificio.`],
    clan_board: (d) => ['🎗️ Classifica dei clan', `[${d.tag}] è arrivato ${d.place}°${plus(d, ': +')}.`],
    clan_tourney: (d) => ['🏆 Torneo dei clan', `[${d.tag}] ${d.place === 1 ? "l'ha vinto" : 'è arrivato in finale'}${plus(d, ': +')}.`],
    clan_war_win: (d) => ['🎌 Guerra di clan vinta', `Contro [${d.vs}]${plus(d, ': +')}.`],
    clan_yokai: (d) => ['👹 Uno yokai sulla sala', `[${d.tag}] ha un'ora per batterlo insieme.`],
    clan_yokai_win: (d) => ['👹 Yokai battuto', `[${d.tag}] ce l'ha fatta: c'è un regalo per ${d.name}.`],
    clan_fish_cup: (d) => ['🎣 Gara di pesca vinta', `[${d.tag}]${plus(d, ` · ${d.name} +`)}`],
    clan_fireworks: (d) => ['🎆 Notte dei fuochi', `[${d.tag}]: c'è un regalo per ${d.name}.`],
    clan_merchant: (d) => ['🧳 Un mercante', `Visita [${d.tag}] per un'ora.`],
    clan_lottery: (d) => ['🎟 Lotteria del clan', `[${d.tag}]: ${d.winner} ha vinto ${d.ki} Ki.`],
    clan_birthday: (d) => ['🎂 Buon compleanno', `[${d.tag}] ha un ricordo per ${d.name}.`],
    clan_refund: (d) => ['🎌 Ki restituiti', `${d.name} ha riavuto i ${d.ki} Ki di [${d.tag}].`],
    clan_swap: (d) => ['🔁 Uno scambio nel clan', `${d.from} ne propone uno a ${d.name}.`],
    clan_swap_done: (d) => ['🔁 Scambio fatto', `${d.with} ha accettato quello di ${d.name}.`],
    test: ['🔔 Le notifiche funzionano', 'Questa è la prova che hai chiesto.'],
    generic: 'È successo qualcosa sulle isole.',
  },
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const t = TEXT[LANG];
      let title = 'TownCoded';
      let body = t.generic;
      let tag = 'towncoded';
      try {
        // iPhone turns notifications off for good after a few pushes that showed nothing: never wait long for the text.
        const res = await fetch('/api/v1/session/notices', { credentials: 'include', signal: AbortSignal.timeout(6000) });
        if (res.ok) {
          const data = await res.json();
          const n = (data.notices || []).find((x) => !x.read);
          if (data.test) {
            [title, body] = t.test;
            tag = 'towncoded-test';
          } else if (n) {
            const d = n.data || {};
            // One newer than this file (a phone keeps it for a while): the generic words, never the name of its code.
            if (t[n.type]) [title, body] = t[n.type](d);
            tag = `towncoded-${n.id}`;
          }
        }
      } catch (e) {
        // offline: keep the generic text
      }
      await self.registration.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const tab = open.find((c) => new URL(c.url).origin === self.location.origin);
      if (tab) {
        await tab.focus();
        return tab.navigate('/me');
      }
      return self.clients.openWindow('/me');
    })(),
  );
});
