// Offline support. Network-first so a new deploy is picked up as soon as the
// phone is online; every successful same-origin GET is cached, and the cache
// answers when the network is unavailable.
const VERSION = '1.2.0';
const CACHE = 'neon-skyline-' + VERSION;
const CORE = ['./', './index.html', './main.js', './manifest.json', './css/pinball.css',
  './engine/artkit.js', './engine/assets.js', './engine/audio.js', './engine/builder.js', './engine/dmd.js', './engine/game.js',
  './engine/haptics.js', './engine/input.js', './engine/physics.js', './engine/renderer.js', './engine/store.js',
  './engine/version.js', './engine/recorder.js', './engine/tuning.js', './engine/progress.js', './engine/custom.js',
  './tables/index.js', './tables/neon-skyline.js',
  './editor.html', './editor.js',
  './tables/neon-skyline/playfield.jpg', './tables/neon-skyline/hud-frame.jpg', './tables/neon-skyline/flipL.png', './tables/neon-skyline/flipR.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('neon-skyline-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // network first (fresh versions), but a slow network falls back to the cached copy after 3 s
  const net = fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  });
  net.catch(() => {});   // a late network failure after the cache answered is not an error
  const cached = () => caches.match(req, { ignoreSearch: true });
  const slow = new Promise((res) => setTimeout(res, 3000)).then(cached).then((r) => r || net);
  e.respondWith(Promise.race([net, slow]).catch(() => cached().then((r) => r || caches.match('./index.html'))));
});
