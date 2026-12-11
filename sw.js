// 浪浪回家 Service Worker（PWA）
// 策略：網站自己的頁面與程式「網路優先」，離線時改用快取；CDN 套件與字型「快取優先」。
// Google Sheets、新聞、天氣等即時資料不快取，避免顯示過期資料。
const VERSION = 'strayhome-v12';
const SHELL_CACHE = `${VERSION}-shell`;
const CDN_CACHE = `${VERSION}-cdn`;

const SHELL_FILES = [
  './',
  'index.html',
  'offline.html',
  '404.html',
  'css/style.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'api.mapbox.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    // cache: 'no-cache' 讓瀏覽器每次都向伺服器確認是否有新版，改了程式立刻生效
    const response = await fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' });
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    if (request.mode === 'navigate') return cache.match('offline.html');
    throw new Error('offline');
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CDN_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(request));
    return;
  }
  // 地圖圖磚（api.mapbox.com/v4、styles）量大，只快取 GL JS 與 CSS 套件本身
  if (CDN_HOSTS.includes(url.hostname) && !(url.hostname === 'api.mapbox.com' && !url.pathname.startsWith('/mapbox-gl-js/'))) {
    event.respondWith(cacheFirst(request));
  }
  // 其餘（Google Sheets、新聞 API、天氣 API、地圖圖磚）直接走網路
});
