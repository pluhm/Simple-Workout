// Service worker: precache the app shell, then stale-while-revalidate.
// The app works fully offline after the first visit. Bump CACHE when shipping changes
// that must reach installed copies immediately (otherwise they update on the next launch).

const CACHE = 'simple-workout-v2';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'js/app.js', 'js/data/routine.js',
  'js/lib/dates.js', 'js/lib/stats.js', 'js/lib/store.js', 'js/lib/demo.js',
  'js/ui/util.js', 'js/ui/body.js', 'js/ui/charts.js',
  'js/ui/workout.js', 'js/ui/progress.js', 'js/ui/weight.js', 'js/ui/plan.js',
  'assets/icons/icon.svg', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(request, res.clone()));
          return res;
        })
        .catch(() => hit);
      return hit || network;
    }),
  );
});
