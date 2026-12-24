// Offline support. Network-first so a new deploy is picked up as soon as the
// phone is online; every successful same-origin GET is cached, and the cache
// answers when the network is unavailable.
const VERSION = '1.4.3';
const CACHE = 'treasure-island-' + VERSION;
const CORE = ['./', './index.html', './main.js', './manifest.json', './css/pinball.css',
  './engine/artkit.js', './engine/assets.js', './engine/audio.js', './engine/builder.js', './engine/dmd.js', './engine/game.js',
  './engine/haptics.js', './engine/input.js', './engine/physics.js', './engine/renderer.js', './engine/store.js',
  './engine/version.js', './engine/recorder.js', './engine/tuning.js', './engine/progress.js', './engine/custom.js',
  './tables/index.js', './tables/treasure-island.js',
  './editor.html', './editor.js',
  './tables/treasure-island/voice/ball-locked.mp3', './tables/treasure-island/voice/ball-saved.mp3', './tables/treasure-island/voice/banked-big.mp3', './tables/treasure-island/voice/banked.mp3', './tables/treasure-island/voice/boarding.mp3', './tables/treasure-island/voice/buried.mp3', './tables/treasure-island/voice/cannon.mp3', './tables/treasure-island/voice/cannons-ready.mp3', './tables/treasure-island/voice/combo-2.mp3', './tables/treasure-island/voice/combo-3.mp3', './tables/treasure-island/voice/combo-4.mp3', './tables/treasure-island/voice/danger.mp3', './tables/treasure-island/voice/fury.mp3', './tables/treasure-island/voice/game-over.mp3', './tables/treasure-island/voice/hold-full.mp3', './tables/treasure-island/voice/jackpot.mp3', './tables/treasure-island/voice/lock-lit.mp3', './tables/treasure-island/voice/loot-lost.mp3', './tables/treasure-island/voice/map-complete.mp3', './tables/treasure-island/voice/multiball.mp3', './tables/treasure-island/voice/multiplier.mp3', './tables/treasure-island/voice/skill-shot.mp3', './tables/treasure-island/voice/super-jackpot.mp3', './tables/treasure-island/voice/super-lit.mp3', './tables/treasure-island/voice/tilt.mp3', './tables/treasure-island/voice/welcome.mp3',
  './tables/treasure-island/playfield.jpg', './tables/treasure-island/hud-frame.jpg', './tables/treasure-island/flipL.png', './tables/treasure-island/flipR.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('treasure-island-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
  // offline and not cached: a page gets the game's page; anything else (an image, a sound) fails as itself
  const page = req.mode === 'navigate';
  e.respondWith(Promise.race([net, slow]).catch(() => cached().then((r) => r || (page ? caches.match('./index.html') : Response.error()))));
});
