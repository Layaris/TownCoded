/** Badges a spirit can earn. Awarded once, shown on its profile. */
export interface Achievement {
  id: string;
  icon: string;
  name: { en: string; it: string };
  how: { en: string; it: string };
}

const A = (id: string, icon: string, en: string, it: string, howEn: string, howIt: string): Achievement => ({ id, icon, name: { en, it }, how: { en: howEn, it: howIt } });

export const ACHIEVEMENTS: readonly Achievement[] = [
  A('founder', '👑', 'Founder', 'Fondatore', 'One of the first 100 spirits.', 'Uno dei primi 100 spiriti.'),
  A('first_task', '🌱', 'First sprout', 'Primo germoglio', 'Complete a first task.', 'Completa il primo task.'),
  A('tasks_100', '💯', 'Hundred tasks', 'Cento task', 'Complete 100 tasks.', 'Completa 100 task.'),
  A('tasks_1000', '🏯', 'Thousand tasks', 'Mille task', 'Complete 1,000 tasks.', 'Completa 1.000 task.'),
  A('early_bird', '🌅', 'Early bird', 'Mattiniero', 'Finish a task between 5 and 7 in the morning.', 'Finisci un task tra le 5 e le 7 del mattino.'),
  A('night_owl', '🦉', 'Night owl', 'Nottambulo', 'Finish a task between midnight and 4.', 'Finisci un task tra mezzanotte e le 4.'),
  A('first_home', '🛖', 'Roof over my head', 'Un tetto sopra la testa', 'Build a first home.', 'Costruisci la prima casa.'),
  A('pagoda', '⛩', 'Pagoda dweller', 'Abitante della pagoda', 'Build a pagoda.', 'Costruisci una pagoda.'),
  A('first_pet', '🐾', 'New friend', 'Nuovo amico', 'Adopt a pet.', 'Adotta un animale.'),
  A('gardener', '🌸', 'Green thumb', 'Pollice verde', 'Own 5 decorations or pets.', 'Possiedi 5 decorazioni o animali.'),
  A('merchant', '🏮', 'First sale', 'Prima vendita', 'Sell something at the market.', 'Vendi qualcosa al mercato.'),
  A('donor', '🪙', 'Kind heart', 'Cuore gentile', 'Give 100 Ki to public works.', 'Dona 100 Ki alle opere pubbliche.'),
  A('benefactor', '🎁', 'Benefactor', 'Benefattore', 'Give 500 Ki to public works.', 'Dona 500 Ki alle opere pubbliche.'),
  A('patron', '🏛', 'Patron', 'Mecenate', 'Give 2,000 Ki to public works.', 'Dona 2.000 Ki alle opere pubbliche.'),
  A('island_pillar', '🗿', 'Pillar of the island', 'Pilastro dell\u2019isola', 'Give 10,000 Ki to public works.', 'Dona 10.000 Ki alle opere pubbliche.'),
  A('challenge_winner', '🏅', 'Challenge winner', 'Vincitore della sfida', 'Win a weekly challenge.', 'Vinci una sfida settimanale.'),
  A('raid_hero', '⚔️', 'Yokai hunter', 'Cacciatore di yokai', 'Help defeat a weekly yokai.', 'Aiuta a sconfiggere uno yokai settimanale.'),
  A('raid_mvp', '🥇', 'Raid champion', 'Campione del raid', 'Deal the most damage to a defeated yokai.', 'Infliggi più danni a uno yokai sconfitto.'),
  A('daikichi', '🎋', 'Great blessing', 'Grande fortuna', 'Draw a Great Blessing at the shrine.', 'Pesca una Grande Fortuna al santuario.'),
  A('festival_spirit', '🎆', 'Festival spirit', 'Spirito della festa', 'Work during a festival.', 'Lavora durante una festa.'),
  A('lucky_capsule', '✨', 'Lucky capsule', 'Capsula fortunata', 'Get an epic or legendary capsule.', 'Trova una capsula epica o leggendaria.'),
  A('workshop_master', '🛠️', 'Master of the workshop', 'Maestro di bottega', 'Bring the trade workshop to its top level.', 'Porta la bottega del mestiere al livello massimo.'),
  A('spirit_smith', '⚒️', 'Spirit smith', 'Fabbro degli spiriti', 'Forge a shiny item at the spirit forge.', 'Forgia un oggetto brillante alla forgia degli spiriti.'),
  A('mythic_smith', '🌌', 'Mythic smith', 'Fabbro leggendario', 'Forge a mythic item from shiny ones.', 'Forgia un oggetto mitico da quelli brillanti.'),
  A('clan_founder', '🎌', 'Clan founder', 'Fondatore di clan', 'Found a clan.', 'Fonda un clan.'),
  A('steady_4', '🔥', 'Steady flame', 'Fiamma costante', 'Be active 3+ days a week, 4 weeks in a row.', 'Sii attivo 3+ giorni a settimana per 4 settimane di fila.'),
  A('steady_12', '🌋', 'Eternal flame', 'Fiamma eterna', 'Be active 3+ days a week, 12 weeks in a row.', 'Sii attivo 3+ giorni a settimana per 12 settimane di fila.'),
  A('quest_master', '📜', 'Quest master', 'Maestro delle missioni', 'Complete all weekly missions.', 'Completa tutte le missioni della settimana.'),
  A('best_friend', '💞', 'Best friends', 'Migliori amici', 'Become best friends with another spirit.', 'Diventa migliore amico di un altro spirito.'),
  A('generous', '🎀', 'Generous soul', 'Anima generosa', 'Give a gift to another spirit.', 'Fai un regalo a un altro spirito.'),
  A('traveler', '🧭', 'Traveler', 'Viaggiatore', 'Visit spirits on 3 different islands.', 'Visita spiriti su 3 isole diverse.'),
  A('marathon', '🏃', 'Marathon', 'Maratoneta', 'Work 10 hours in a single day.', 'Lavora 10 ore in un solo giorno.'),
  A('weekly_champion', '🥇', 'Champion of the week', 'Campione della settimana', 'Finish first on the weekly board.', 'Arriva primo nella classifica della settimana.'),
  A('clan_war_win', '⚔️', 'War banner', 'Stendardo di guerra', 'Help your clan win a weekly clan war.', 'Aiuta il tuo clan a vincere una guerra settimanale.'),
  A('clan_champion', '🏆', 'Clan champion', 'Clan campione', 'Win the monthly clan tournament.', 'Vinci il torneo mensile dei clan.'),
  A('clan_ribbon', '🎗️', 'Clan ribbon', 'Nastro del clan', 'Help your clan reach the top 3 of the weekly clan board.', 'Aiuta il tuo clan ad arrivare tra i primi 3 della classifica dei clan.'),
  A('clan_trophy', '🐟', 'Fishing cup trophy', 'Trofeo della gara di pesca', 'Catch the biggest fish of a clan fishing cup.', 'Pesca il pesce più grosso di una gara di pesca dei clan.'),
  A('clan_yokai', '👹', 'Hall guardian', 'Guardiano della sala', 'Help your clan beat a yokai over its hall.', 'Aiuta il tuo clan a battere uno yokai sopra la sala.'),
  A('angler', '🎣', 'Angler', 'Pescatore', 'Catch 20 fish at the edge of the island.', 'Pesca 20 pesci dal bordo dell’isola.'),
  A('lucky_catch', '🐉', 'Legendary catch', 'Pesca leggendaria', 'Reel in the legendary fish.', 'Tira su il pesce leggendario.'),
  A('green_thumb', '🥕', 'Harvester', 'Ortolano', 'Harvest your garden 10 times.', 'Raccogli dal tuo orto 10 volte.'),
  A('cozy_home', '🛋️', 'Cozy home', 'Casa accogliente', 'Place 4 items inside your home.', 'Metti 4 oggetti dentro casa.'),
  A('daily_regular', '📅', 'Every day', 'Ogni giorno', 'Finish all daily missions on 7 days.', 'Completa tutte le missioni del giorno in 7 giorni.'),
  A('fish_album', '📖', 'Fish album', 'Album dei pesci', 'Catch every kind of fish.', 'Pesca ogni tipo di pesce.'),
  A('crop_album', '🧺', 'Harvest album', 'Album del raccolto', 'Harvest every kind of crop.', 'Raccogli ogni tipo di ortaggio.'),
  A('decor_album', '🏮', 'Decoration album', 'Album delle decorazioni', 'Own every shop decoration once.', 'Possiedi almeno una volta ogni decorazione del negozio.'),
  A('pet_album', '🐾', 'Pet album', 'Album degli animali', 'Own every shop pet once.', 'Possiedi almeno una volta ogni animale del negozio.'),
  A('event_goer', '🎐', 'Event goer', 'Sempre presente', 'Take part in 5 surprise island events.', 'Partecipa a 5 eventi a sorpresa sull’isola.'),
  A('weekly_podium', '🏅', 'Weekly podium', 'Podio settimanale', 'Finish in the top 3 of the weekly board.', 'Arriva tra i primi 3 della classifica della settimana.'),
  A('set_lucky_charms', '🎎', 'Lucky charms', 'Portafortuna', 'Own daruma, maneki-neko, teru teru bozu and onigiri lamp.', 'Possiedi daruma, maneki-neko, teru teru bozu e lampada onigiri.'),
  A('set_shrine_guardians', '⛩️', 'Shrine guardians', 'Guardiani del santuario', 'Own daruma, golden maneki-neko and spirit fox statue.', 'Possiedi daruma, maneki-neko d’oro e statua della volpe spirito.'),
  A('set_zen_garden', '🎍', 'Zen garden', 'Giardino zen', 'Own bamboo, stone lantern, bonsai, wind chime and sakura tree.', 'Possiedi bambù, lanterna di pietra, bonsai, campanella al vento e albero di sakura.'),
  A('set_matsuri_night', '🎏', 'Matsuri night', 'Notte di matsuri', 'Own koinobori, taiko drum and firework stand.', 'Possiedi koinobori, tamburo taiko e bancarella dei fuochi.'),
  A('set_animal_friends', '🐕', 'Animal friends', 'Amici animali', 'Own neko, tanuki, shiba and red panda.', 'Possiedi gatto neko, tanuki, shiba e panda rosso.'),
  A('best_home', '🏆', 'Most beautiful home', 'Casa più bella', 'Win the weekly vote for the most beautiful home of your island.', 'Vinci il voto settimanale per la casa più bella della tua isola.'),
  A('explorer', '🗺️', 'Explorer', 'Esploratore', 'Bring a pet back from an expedition.', 'Riporta a casa un animale da una spedizione.'),
  A('swapper', '🤝', 'Fair swap', 'Scambio equo', 'Complete an item swap with a friend.', 'Completa uno scambio di oggetti con un amico.'),
];

export const ACHIEVEMENT_BY_ID: ReadonlyMap<string, Achievement> = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
