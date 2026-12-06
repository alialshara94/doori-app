/* Doori service worker: shows the "order ready" notification when the page is
   closed or the phone is locked. Plain JS on purpose (no build step). */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const title = data.title || 'طلبك جاهز!';
  const token = ((data.url || '').match(/^\/o\/([A-Za-z0-9]+)/) || [])[1];

  // Tell the server the notification really reached the phone (pilot metric "push_shown").
  const report = token
    ? fetch(`/api/orders/by-token/${token}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'push_shown', channel: 'push' }),
        keepalive: true,
      }).catch(() => undefined)
    : Promise.resolve();

  event.waitUntil(
    Promise.all([report, self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag || 'doori-order',
      renotify: true,
      requireInteraction: true,
      vibrate: [400, 200, 400, 200, 400, 200, 400],
      dir: 'rtl',
      lang: 'ar',
      icon: '/icon.png',
      badge: '/icon.png',
      data: { url: data.url || '/' },
    })]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const open = clients.find((c) => c.url === url) || clients[0];
      if (open && 'focus' in open) return open.focus();
      return self.clients.openWindow(url);
    }),
  );
});
