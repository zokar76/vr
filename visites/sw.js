// Garde l'app sur l'appareil : après une première ouverture, elle marche sans réseau.
// Le réseau reste prioritaire, donc une modification du projet est prise en compte dès que le réseau revient.
// Un cache par app, d'après son adresse : plusieurs apps du même site ne se gênent pas. Changer VERSION si BASE change.
const VERSION = 9, PREFIXE = 'vr:' + new URL(registration.scope).pathname + ':', CACHE = PREFIXE + VERSION, CDN = 'https://cdn.jsdelivr.net/npm/';
const BASE = ['./', 'index.html', 'visite.html', 'essai.html', 'style.css', 'app.js', 'annonce.mjs', 'stockage.js', 'transfert.js', 'relief.js', 'selection.mjs', 'pieces-image.js', 'journal.js', 'moteur-vr.js', 'visite.js', 'autour.js', 'essai.js', 'reglages.json',
  CDN + 'three@0.180.0/build/three.module.min.js', CDN + 'three@0.180.0/build/three.core.min.js', CDN + '@sparkjsdev/spark@2.1.0/dist/spark.module.min.js'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(BASE.map(u => c.add(new Request(u, { cache: 'reload' })))))); });
addEventListener('activate', e => e.waitUntil(Promise.all([clients.claim(), caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n))))])));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), local = u.origin === location.origin, cdn = e.request.url.startsWith(CDN);
  if (e.request.method !== 'GET' || !(local || cdn)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), garde = await c.match(e.request, { ignoreSearch: local });
    if (cdn && garde) return garde;                               // versions figées : jamais périmées
    try {
      // L'hébergeur autorise Chrome à garder un fichier 10 minutes : sans revalidation, on mélange ancienne et nouvelle version.
      const r = await (!local ? fetch(e.request) : fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }));
      if (r.status === 200) c.put(local ? u.origin + u.pathname : e.request, r.clone()).catch(() => {});
      return r.status >= 500 && garde ? garde : r;
    } catch (err) { if (garde) return garde; throw err; }
  })());
});
