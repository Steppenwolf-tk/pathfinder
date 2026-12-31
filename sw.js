// Pathfinder - service worker: pliki apki i bibliotek w pamięci, żeby startowała bez zasięgu.
// Mapy, trasy z OSRM, wysokości i logowanie Google zawsze idą prosto do sieci.
const VERSION = 'pf-2026-12-31c';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/logo-96.png', './icons/favicon-48.png', './icons/apple-touch-icon.png'];
const LIB_HOSTS = ['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'pf-lib').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  // strona apki: najpierw sieć (żeby od razu była najnowsza wersja), bez zasięgu kopia
  if(req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.html'))){
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try{
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
        const r = await fetch(req, {signal:ctl.signal}); clearTimeout(t);
        if(r.ok) c.put('./index.html', r.clone());
        return r;
      }catch(err){ return (await c.match('./index.html')) || (await c.match('./')) || Response.error(); }
    })());
    return;
  }
  if(url.origin === location.origin){
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => { if(r.ok){ const cl = r.clone(); caches.open(VERSION).then(c => c.put(req, cl)); } return r; })));
    return;
  }
  // biblioteki z CDN: z pamięci od razu, w tle odświeżenie
  if(LIB_HOSTS.includes(url.hostname)){
    e.respondWith(caches.open('pf-lib').then(async c => {
      const m = await c.match(req);
      const net = fetch(req).then(r => { if(r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => m);
      return m || net;
    }));
  }
});
