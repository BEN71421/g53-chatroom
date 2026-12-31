// G5-3 聊天室 · Service Worker
//
// 两件事：
//   1) 离线缓存：页面导航「网络优先」，静态资源「stale-while-revalidate」，离线时给一个暖纸风格的小页面。
//   2) Web Push 通知：网页没打开时，浏览器把服务器发来的推送交到这里，由它弹出系统通知（原有能力，必须保留）。
//
// 缓存红线：/api/*（动态、隐私、EventSource 流、语音等大二进制）、非 GET 请求、/sw.js 自身、
// 带 Range 的请求（音频拖动）、/sounds/ 与 /vip/ 大文件、声音文件 —— 一律不进缓存。
//
// 注意：改了这个文件后请把下面的 CACHE_VERSION 加一，旧缓存会在 activate 时清掉。

const CACHE_VERSION = 'g53-v4';
const CACHE_PREFIX = 'g53-static-';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const OFFLINE_URL = '/offline.html';

// 安装时预缓存的小而稳定的资源。不要往这里加大文件（vip-tiers.png、音频、字体等）。
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon-180.png',
  '/icons/badge-96.png',
  '/branding/53-logo-icon.svg',
  '/branding/53-logo-icon.png',
  '/newyear.css',
  '/newyear.js',
];

// 走 stale-while-revalidate 的静态资源扩展名。
const STATIC_ASSET_RE = /\.(?:css|js|mjs|svg|png|webp|jpe?g|gif|ico|woff2?|webmanifest)$/i;
// 这些路径一律不拦截、不缓存。
const NEVER_CACHE_PREFIXES = ['/api/', '/sounds/', '/vip/'];
const NEVER_CACHE_PATHS = new Set(['/sw.js']);
// 静态扩展名里也要排除的音频格式（体积大、没必要离线）。
const AUDIO_RE = /\.(?:wav|mp3|ogg|m4a|aac|flac)$/i;

// 没有离线页面缓存（例如用户还没访问过）时的最后兜底。
const FALLBACK_HTML =
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>网络暂时走丢了</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#f3eee3;color:#1c2541;font:16px/1.7 system-ui,sans-serif">' +
  '<main style="text-align:center;padding:28px"><h1 style="font-size:22px">网络暂时走丢了</h1><p>你正在离线。恢复网络后刷新一下就好。</p></main></body></html>';

// ---------- 工具函数 ----------

function isCacheableResponse(response) {
  return Boolean(response) && response.ok && response.status === 200 && response.type === 'basic';
}

/** 去掉查询串后的缓存键：静态文件不管 ?v= 都是同一份内容。 */
function cacheKeyFor(url) {
  return `${url.origin}${url.pathname}`;
}

function isNeverCached(pathname) {
  if (NEVER_CACHE_PATHS.has(pathname)) return true;
  for (const prefix of NEVER_CACHE_PREFIXES) {
    if (pathname.startsWith(prefix)) return true;
  }
  return false;
}

function isStaticAsset(pathname) {
  if (AUDIO_RE.test(pathname)) return false;
  return STATIC_ASSET_RE.test(pathname);
}

// ---------- 生命周期 ----------

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // 逐个 add，单个失败不影响整体安装（比如某个文件还没加进服务器的静态白名单）。
      try {
        const cache = await caches.open(CACHE_NAME);
        await Promise.all(
          PRECACHE_URLS.map(async (url) => {
            try {
              await cache.add(new Request(url, { cache: 'reload' }));
            } catch {
              // 单个资源预缓存失败：忽略，用到时还会再走网络。
            }
          }),
        );
      } catch {
        // 缓存不可用也不阻止 Service Worker 装上（至少 Web Push 还得能用）。
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)),
        );
      } catch {
        // ignore
      }
      await self.clients.claim();
    })(),
  );
});

// ---------- 页面导航：网络优先，离线回退到缓存页面 → /offline.html ----------

async function handleNavigate(event, request, url) {
  const key = cacheKeyFor(url);
  try {
    const response = await fetch(request);
    // 只缓存干净的 200 HTML；重定向后的响应不能拿去给导航请求用，所以跳过。
    if (isCacheableResponse(response) && !response.redirected) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(key, copy)).catch(() => {}));
    }
    return response;
  } catch {
    // 离线（或网络请求直接失败）：先用同一路径缓存过的页面，再退到 /offline.html。
    try {
      const cache = await caches.open(CACHE_NAME);
      const cachedPage = await cache.match(key);
      if (cachedPage) return cachedPage;
      const offlinePage = await cache.match(OFFLINE_URL);
      if (offlinePage) return offlinePage;
    } catch {
      // 连缓存都打不开：走下面的兜底 HTML
    }
    return new Response(FALLBACK_HTML, {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
}

// ---------- 静态资源：stale-while-revalidate ----------

async function staleWhileRevalidate(event, request, url) {
  const key = cacheKeyFor(url);
  let cache = null;
  let cached = null;
  try {
    cache = await caches.open(CACHE_NAME);
    cached = await cache.match(key);
  } catch {
    cached = null;
  }

  // 后台更新：拿到新内容就写回缓存；失败（离线）就安静地返回 null。
  const revalidate = fetch(request)
    .then((response) => {
      if (cache && isCacheableResponse(response)) {
        const copy = response.clone();
        return cache
          .put(key, copy)
          .catch(() => {})
          .then(() => response);
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    // 先把缓存还给页面，同时让上面的 revalidate 在后台跑完。
    event.waitUntil(revalidate);
    return cached;
  }

  const fresh = await revalidate;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline', headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

// ---------- fetch 分发 ----------

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // 写操作永远走网络

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return; // 跨域不拦
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const pathname = url.pathname;
  if (isNeverCached(pathname)) return; // /api/*、/sw.js、/sounds/、/vip/
  if (request.headers.has('range')) return; // 音频拖动等 Range 请求不缓存

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(event, request, url));
    return;
  }

  if (isStaticAsset(pathname)) {
    event.respondWith(staleWhileRevalidate(event, request, url));
  }
  // 其它请求（POST、EventSource 的 /api/stream、未列出的路径……）不拦截，交给浏览器直接走网络。
});

// ---------- 页面的消息：提示“有新版本”时让等待中的 SW 立刻接管 ----------

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data && data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ---------- Web Push（原有能力，保留） ----------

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
    icon: data.icon || '/branding/53-logo-icon.png', // 已存在的 512×512 PNG，和 app.js 里用的一致
    badge: data.badge || '/icons/badge-96.png', // 通知小图标（纯白剪影，安卓会自己着色）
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
      if (!all.length) {
        if (self.clients.openWindow) await self.clients.openWindow(url);
        return;
      }
      // 优先聚焦已经停在目标页面上的窗口，否则聚焦第一个窗口并把它导航到目标地址。
      let target = null;
      let targetPath = '';
      try {
        targetPath = new URL(url, self.location.origin).pathname;
      } catch {
        targetPath = '';
      }
      for (const client of all) {
        if (!client || !('focus' in client)) continue;
        try {
          if (!target && targetPath && new URL(client.url).pathname === targetPath) target = client;
        } catch {
          // ignore
        }
      }
      target = target || all.find((client) => client && 'focus' in client) || null;
      if (target) {
        try {
          await target.focus();
          if ('navigate' in target) await target.navigate(url).catch(() => {});
        } catch {
          if (self.clients.openWindow) await self.clients.openWindow(url);
        }
        return;
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});

// 浏览器悄悄换掉了推送订阅时（比如订阅过期），尽量用当前登录状态重新订阅并告诉服务器。
// 没有登录 / 服务器没配 VAPID / 用户已关通知时这里会静默失败，不影响其它功能。
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        let subscription = event.newSubscription || null;
        if (!subscription) {
          const statusResponse = await fetch('/api/push/status', { cache: 'no-store', credentials: 'same-origin' });
          if (!statusResponse.ok) return;
          const status = await statusResponse.json().catch(() => ({}));
          if (!status || !status.publicKey) return;
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(status.publicKey),
          });
        }
        if (!subscription) return;
        const payload = typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription;
        await fetch('/api/push/subscribe', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: payload }),
        });
      } catch {
        // 静默失败：下次用户打开页面并开启通知时会重新订阅。
      }
    })(),
  );
});
