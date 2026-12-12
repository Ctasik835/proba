/* Service worker оболочки. Имя кэша = 'ges-shell-' + APP_VERSION из
   version.js: поднимаете версию там — старый кэш сбрасывается сам. */
importScripts('./version.js');
const CACHE = 'ges-shell-' + (self.APP_VERSION || 'dev');

const SHELL = [
  './',
  './index.html',
  './style.css',
  './version.js',
  './model.js',
  './app.js',
  './period-cache.js',
  './reservoirs-data.js',
  './rivers-data.js',
  './terrain-data.js',
  './climate-data.js',
  './perovka-weather.js',
  './perovka-observations.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/images/layers.png',
  './vendor/leaflet/images/layers-2x.png',
  './vendor/leaflet/images/marker-icon.png',
  './vendor/leaflet/images/marker-icon-2x.png',
  './vendor/leaflet/images/marker-shadow.png',
  './vendor/chart.js/chart.umd.js'
];
const SCOPE = self.registration.scope;
const SHELL_URLS = new Set(SHELL.map(path => new URL(path, SCOPE).href));
const OFFLINE_PAGE = new URL('./index.html', SCOPE).href;

self.addEventListener('install', e => {
  // Активируем новую версию только после загрузки всей оболочки.
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('ges-shell-') && key !== CACHE)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isShell = SHELL_URLS.has(url.href);
  const isNavigation = e.request.mode === 'navigate' && url.href.startsWith(SCOPE);
  if (!isShell && !isNavigation) return;

  // Свежие файлы берём с сервера, при потере сети открываем оболочку из кэша.
  e.respondWith((async () => {
    let response;
    try {
      response = await fetch(e.request);
    } catch {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(e.request);
      if (cached) return cached;
      if (isNavigation && url.href !== OFFLINE_PAGE && await cache.match(OFFLINE_PAGE)) {
        // Относительные ссылки оболочки должны разрешаться от index.html.
        return Response.redirect(OFFLINE_PAGE);
      }
      return Response.error();
    }

    if (isShell && response.status === 200) {
      // Ошибка записи в кэш не должна мешать открыть доступный онлайн файл.
      try {
        const cache = await caches.open(CACHE);
        await cache.put(e.request, response.clone());
      } catch {}
    }
    return response;
  })());
});

/* Страница просит сообщить о новой версии — перепроверяем SW по возврату
   на вкладку, а не раз в сутки, как в дефолте браузера. */
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});
