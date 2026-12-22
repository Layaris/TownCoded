// TownCoded service worker: makes the site installable as an app and shows the optional notifications.
// Pushes arrive empty; we fetch the latest unread notice from our own site, so nothing personal travels
// through the push services. The page registers this file as /sw.js?lang=it|en to pick the language.
const LANG = new URL(self.location.href).searchParams.get('lang') === 'it' ? 'it' : 'en';

const AI = { claude: 'Claude', chatgpt: 'ChatGPT', codex: 'Codex', gemini: 'Gemini', grok: 'Grok', copilot: 'Copilot', mistral: 'Mistral', deepseek: 'DeepSeek', llama: 'Llama', other: 'AI' };
const aiName = (d) => (d.ai ? String(d.ai) : AI[d.model] || (LANG === 'it' ? 'La tua AI' : 'Your AI'));

const TEXT = {
  en: {
    task_done: (d) => [`✅ ${aiName(d)} finished a task`, `${d.name} · ${d.minutes} min of work`],
    rank_up: (d) => ['⭐ New rank', `${d.name} rose to a new rank!`],
    garden_ready: (d) => ['🥕 Garden ready', `${d.name}'s garden can be harvested.`],
    task_stopped: (d) => [`⚠️ ${aiName(d)} stopped`, `${d.name} · silent for ${d.quiet} min, mid-task`],
    fish_ready: (d) => ['🎣 Fishing is open', `${d.name} can fish again (${d.left} casts left today).`],
    expedition_ready: (d) => ['🧭 Back from the expedition', `${d.name}'s pet is home with a find.`],
    game_night: (d) => ['🎉 Game night soon', `In ${d.minutes} minutes a surprise game on the island, with double tokens.`],
    isle_champion: (d) => ['👑 Champion of the week', `${d.name} wears the crown of the island games.`],
    test: ['🔔 Notifications work', 'This is the test you asked for.'],
    generic: 'Something happened on the isles.',
  },
  it: {
    task_done: (d) => [`✅ ${aiName(d)} ha finito un task`, `${d.name} · ${d.minutes} min di lavoro`],
    rank_up: (d) => ['⭐ Nuovo grado', `${d.name} è salito di grado!`],
    garden_ready: (d) => ['🥕 Orto pronto', `L'orto di ${d.name} si può raccogliere.`],
    task_stopped: (d) => [`⚠️ ${aiName(d)} si è interrotta`, `${d.name} · in silenzio da ${d.quiet} min, a metà task`],
    fish_ready: (d) => ['🎣 Si può pescare', `${d.name} può pescare di nuovo (oggi restano ${d.left} lanci).`],
    expedition_ready: (d) => ['🧭 Tornato dalla spedizione', `L'animale di ${d.name} è a casa con una sorpresa.`],
    game_night: (d) => ['🎉 Tra poco serata giochi', `Tra ${d.minutes} minuti un gioco a sorpresa sull'isola, con gettoni doppi.`],
    isle_champion: (d) => ['👑 Campione della settimana', `${d.name} porta la corona dei giochi dell'isola.`],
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
            if (t[n.type]) [title, body] = t[n.type](d);
            else body = d.name ? `${d.name}: ${n.type.replace(/_/g, ' ')}` : n.type.replace(/_/g, ' ');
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
