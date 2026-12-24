// Offline support. Network-first so a new deploy is picked up as soon as the
// phone is online; every successful same-origin GET is cached, and the cache
// answers when the network is unavailable.
const VERSION = '1.6.0';
const CACHE = 'pinball-' + VERSION;
const CORE = ['./', './index.html', './main.js', './manifest.json', './css/pinball.css',
  './engine/artkit.js', './engine/assets.js', './engine/audio.js', './engine/builder.js', './engine/dmd.js', './engine/game.js',
  './engine/haptics.js', './engine/input.js', './engine/physics.js', './engine/renderer.js', './engine/store.js',
  './engine/version.js', './engine/recorder.js', './engine/tuning.js', './engine/progress.js', './engine/custom.js',
  './tables/index.js', './tables/time-garden.js',
  './editor.html', './editor.js',
  './tables/time-garden/playfield.jpg', './tables/time-garden/hud-frame.jpg', './tables/time-garden/flipL.png', './tables/time-garden/flipR.png',
  './tables/time-garden/voice/angel-save.mp3', './tables/time-garden/voice/ball-saved.mp3', './tables/time-garden/voice/danger.mp3', './tables/time-garden/voice/eclipse-jackpot.mp3', './tables/time-garden/voice/eclipse-lit.mp3', './tables/time-garden/voice/full-moon.mp3', './tables/time-garden/voice/game-over.mp3', './tables/time-garden/voice/garden-awakened.mp3', './tables/time-garden/voice/grand-tour.mp3', './tables/time-garden/voice/kickback.mp3', './tables/time-garden/voice/lock-lit.mp3', './tables/time-garden/voice/moon-run.mp3', './tables/time-garden/voice/multiball.mp3', './tables/time-garden/voice/planet-hop.mp3', './tables/time-garden/voice/starlight-combo.mp3', './tables/time-garden/voice/storm-jackpot.mp3', './tables/time-garden/voice/tilt.mp3', './tables/time-garden/voice/time-jackpot.mp3', './tables/time-garden/voice/time-lock.mp3', './tables/time-garden/voice/time-storm.mp3', './tables/time-garden/voice/time-warp.mp3', './tables/time-garden/voice/welcome.mp3'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pinball-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
