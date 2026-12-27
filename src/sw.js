// The app without a network: a boarding pass has to open in the tunnel to the airport. The files of the app are fetched
// once. Answers of the server are never kept here; the trips have copies of their own, see src/lib/api.ts.
const VERSION = 'sama-%VERSION%';
const FILES = '%FILES%';

self.addEventListener('install', (e) => {
  const fresh = (f) => new Request(new URL(f, self.registration.scope), { cache: 'reload' });
  e.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map(fresh)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  const old = (name) => name.startsWith('sama-') && name !== VERSION;
  e.waitUntil(
    caches
      .keys()
      .then((all) => Promise.all(all.filter(old).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return;
  const kept = (what) => caches.match(what, { ignoreSearch: true, ignoreVary: true });
  if (e.request.mode === 'navigate') {
    // Every address of the app is the same page. The newest one if the network is quick, the kept one if it is not.
    const shell = () => kept(self.registration.scope);
    e.respondWith(
      fetch(e.request, { signal: AbortSignal.timeout(2500) })
        .then((r) => (r.ok ? r : shell().then((s) => s ?? r)))
        .catch(() => shell().then((s) => s ?? Response.error())),
    );
    return;
  }
  e.respondWith(kept(e.request).then((hit) => hit ?? fetch(e.request)));
});
