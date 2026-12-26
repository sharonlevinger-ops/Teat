// Offline support. Network-first so a new deploy is picked up as soon as the
// phone is online; every successful same-origin GET is cached, and the cache
// answers when the network is unavailable.
const VERSION = '1.4.2';
const CACHE = 'neon-skyline-' + VERSION;
const CORE = ['./', './index.html', './main.js', './manifest.json', './css/pinball.css',
  './engine/artkit.js', './engine/assets.js', './engine/audio.js', './engine/builder.js', './engine/dmd.js', './engine/game.js',
  './engine/haptics.js', './engine/input.js', './engine/physics.js', './engine/renderer.js', './engine/store.js',
  './engine/version.js', './engine/recorder.js', './engine/tuning.js', './engine/progress.js', './engine/custom.js',
  './tables/index.js', './tables/neon-skyline.js',
  './editor.html', './editor.js',
  './tables/neon-skyline/voice/ball-locked.mp3', './tables/neon-skyline/voice/ball-saved.mp3', './tables/neon-skyline/voice/barrier-lit.mp3', './tables/neon-skyline/voice/barrier.mp3', './tables/neon-skyline/voice/car-caught.mp3', './tables/neon-skyline/voice/cash-out.mp3', './tables/neon-skyline/voice/chain-reaction.mp3', './tables/neon-skyline/voice/chase.mp3', './tables/neon-skyline/voice/combo-2.mp3', './tables/neon-skyline/voice/combo-3.mp3', './tables/neon-skyline/voice/combo-4.mp3', './tables/neon-skyline/voice/danger.mp3', './tables/neon-skyline/voice/escaped.mp3', './tables/neon-skyline/voice/game-over.mp3', './tables/neon-skyline/voice/hacked.mp3', './tables/neon-skyline/voice/jackpot.mp3', './tables/neon-skyline/voice/kickback.mp3', './tables/neon-skyline/voice/lock-lit.mp3', './tables/neon-skyline/voice/multiball.mp3', './tables/neon-skyline/voice/multiplier.mp3', './tables/neon-skyline/voice/neon-combo.mp3', './tables/neon-skyline/voice/neon-rush.mp3', './tables/neon-skyline/voice/neon-signs.mp3', './tables/neon-skyline/voice/night-ride.mp3', './tables/neon-skyline/voice/overdrive-jackpot.mp3', './tables/neon-skyline/voice/overdrive.mp3', './tables/neon-skyline/voice/reboot.mp3', './tables/neon-skyline/voice/skill-shot.mp3', './tables/neon-skyline/voice/super-jackpot.mp3', './tables/neon-skyline/voice/super-lit.mp3', './tables/neon-skyline/voice/takeover-complete.mp3', './tables/neon-skyline/voice/takeover.mp3', './tables/neon-skyline/voice/tilt.mp3', './tables/neon-skyline/voice/vault-rush.mp3', './tables/neon-skyline/voice/welcome.mp3',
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
  // offline and not cached: a page gets the game's page; anything else (an image, a sound) fails as itself
  const page = req.mode === 'navigate';
  e.respondWith(Promise.race([net, slow]).catch(() => cached().then((r) => r || (page ? caches.match('./index.html') : Response.error()))));
});
