// Service Worker: App offline verfügbar machen.
// App-Dateien: sofort aus dem Cache, im Hintergrund aktualisieren (beim nächsten Start neu).
// audio/index.json: Netz zuerst (damit neue Aufnahmen sofort auftauchen), offline aus dem Cache.
// Aufnahmen: Cache zuerst (Dateinamen ändern sich, wenn eine Aufnahme neu erzeugt wird).
const SHELL = 'chetori-shell-v2';
const AUDIO = 'chetori-audio';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/util.js', 'js/steps.js', 'js/srs.js', 'js/store.js', 'js/sync.js',
  'js/audio.js', 'js/lesson.js', 'js/review.js', 'js/icons.js', 'content/course.js',
  ...Array.from({ length: 10 }, (_, i) => `content/lessons/u${String(i + 1).padStart(2, '0')}.js`),
  'audio/index.json', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
];

// Safari spielt Medien aus dem Service Worker nur mit korrekten 206-Antworten ab.
async function rangeResponse(resp, header) {
  const buf = await resp.arrayBuffer();
  const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(header) || [];
  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : size - 1;
  if (!m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== AUDIO) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // GitHub-API nie anfassen
  const path = url.pathname;

  if (path.endsWith('/audio/index.json')) {
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      try {
        const r = await fetch(e.request, { cache: 'no-cache' });
        if (r.ok) cache.put('audio/index.json', r.clone());
        return r;
      } catch {
        return (await cache.match('audio/index.json')) || new Response('{"items":{}}', { headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  if (path.includes('/audio/') && path.endsWith('.mp3')) {
    e.respondWith((async () => {
      const cache = await caches.open(AUDIO);
      const key = url.origin + path;
      let hit = await cache.match(key);
      if (!hit) {
        const r = await fetch(key); // immer die ganze Datei holen, nicht nur einen Bereich
        if (!r.ok) return r;
        await cache.put(key, r.clone());
        hit = r;
      }
      const range = e.request.headers.get('range');
      return range ? rangeResponse(hit, range) : hit;
    })());
    return;
  }

  // App-Hülle: stale-while-revalidate
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const req = e.request.mode === 'navigate' ? 'index.html' : e.request;
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => {
      if (r.ok && r.type === 'basic') cache.put(req, r.clone());
      return r;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('Offline', { status: 503 });
  })());
});
