// G5-3 聊天室 · 离线通知 Service Worker
// 网页没打开时，浏览器会把服务器发来的 Web Push 交到这里，由它弹出系统通知。

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'G5-3 聊天室', body: event.data ? event.data.text() : '有新消息' };
  }
  const title = data.title || 'G5-3 聊天室';
  const options = {
    body: data.body || '有新消息',
    icon: data.icon || '/branding/53-logo-icon.png',
    badge: data.badge || '/branding/53-logo-icon.png',
    tag: data.tag || 'g53-message',
    renotify: true,
    vibrate: [180, 80, 180],
    data: { url: data.url || '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of all) {
        if ('focus' in client) {
          try {
            await client.focus();
            if ('navigate' in client) await client.navigate(url).catch(() => {});
          } catch {
            // ignore
          }
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});
