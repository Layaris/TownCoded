// TownCoded service worker: only for optional notifications.
// Pushes arrive empty; we fetch the latest unread notice from our own site.
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let title = 'TownCoded';
      let body = 'Something happened on the isles.';
      try {
        const res = await fetch('/api/v1/session/notices', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          const n = (data.notices || []).find((x) => !x.read);
          if (n) body = n.data && n.data.name ? `${n.data.name}: ${n.type.replace(/_/g, ' ')}` : n.type.replace(/_/g, ' ');
        }
      } catch (e) {
        // offline: keep the generic text
      }
      await self.registration.showNotification(title, { body, icon: '/favicon.svg', badge: '/favicon.svg', tag: 'towncoded' });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/me'));
});
