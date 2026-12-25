// Offline support. Network-first so a new deploy is picked up as soon as the
// phone is online; every successful same-origin GET is cached, and the cache
// answers when the network is unavailable.
const VERSION = '1.2.0';
const CACHE = 'golden-hoard-' + VERSION;
const CORE = ['./', './index.html', './main.js', './manifest.json', './css/pinball.css',
  './engine/artkit.js', './engine/assets.js', './engine/audio.js', './engine/builder.js', './engine/config.js', './engine/dmd.js', './engine/game.js',
  './engine/haptics.js', './engine/input.js', './engine/physics.js', './engine/renderer.js', './engine/store.js',
  './engine/version.js', './engine/recorder.js', './engine/tuning.js', './engine/progress.js', './engine/custom.js',
  './tables/index.js', './tables/golden-hoard.js', './tables/golden-hoard-feel.js',
  './editor.html', './editor.js',
  './tables/golden-hoard/voice/ball-locked.mp3', './tables/golden-hoard/voice/ball-saved.mp3', './tables/golden-hoard/voice/combo-2.mp3', './tables/golden-hoard/voice/combo-3.mp3', './tables/golden-hoard/voice/combo-4.mp3', './tables/golden-hoard/voice/danger.mp3', './tables/golden-hoard/voice/firestorm.mp3', './tables/golden-hoard/voice/game-over.mp3', './tables/golden-hoard/voice/golden-hoard.mp3', './tables/golden-hoard/voice/grand.mp3', './tables/golden-hoard/voice/hoard-full.mp3', './tables/golden-hoard/voice/jackpot.mp3', './tables/golden-hoard/voice/kickback.mp3', './tables/golden-hoard/voice/lock-lit.mp3', './tables/golden-hoard/voice/multiball.mp3', './tables/golden-hoard/voice/multiplier.mp3', './tables/golden-hoard/voice/pit.mp3', './tables/golden-hoard/voice/runes.mp3', './tables/golden-hoard/voice/skill-shot.mp3', './tables/golden-hoard/voice/slain.mp3', './tables/golden-hoard/voice/slay-lit.mp3', './tables/golden-hoard/voice/sleeps.mp3', './tables/golden-hoard/voice/stirs.mp3', './tables/golden-hoard/voice/stolen.mp3', './tables/golden-hoard/voice/strike.mp3', './tables/golden-hoard/voice/super-jackpot.mp3', './tables/golden-hoard/voice/super-lit.mp3', './tables/golden-hoard/voice/tilt.mp3', './tables/golden-hoard/voice/wakes.mp3', './tables/golden-hoard/voice/welcome.mp3',
  './tables/golden-hoard/playfield.jpg', './tables/golden-hoard/hud-frame.jpg', './tables/golden-hoard/flipL.png', './tables/golden-hoard/flipR.png', './tables/golden-hoard/lamps.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('golden-hoard-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
