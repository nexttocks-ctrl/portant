// Portant mobile : ouvre l'application sans connexion, et affiche les notifications envoyées par le Mac.
const VERSION = 'portant-1.17.0-66129b';
const FICHIERS = ["./","app.js","automatique.js","donnees.js","icones/180.png","icones/192.png","icones/512.png","icones/badge.png","icones/masque-512.png","js/actions.js","js/annonces.js","js/echange.js","js/exemple.js","js/format.js","js/nuage/firebase.js","js/nuage/recu.js","js/regles.js","js/stockage.js","js/vinted/rapprochement.js","manifest.webmanifest","sn-pro.woff2","style.css"];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n !== VERSION).map((n) => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // les données et les photos ne passent jamais par ce cache
  e.respondWith(caches.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});

const PAGES = { message: 'alertes', offre: 'alertes', vente: 'livraisons', colis: 'livraisons', argent: 'vinted', annonce: 'vinted', rappel: 'livraisons' };
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* une notification illisible s'affiche quand même : l'iPhone l'exige */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.titre || 'Portant', { body: d.texte || 'Ouvre Portant pour voir.', icon: 'icones/192.png', badge: 'icones/badge.png', tag: d.id || undefined, lang: 'fr', data: { page: Object.values(PAGES).includes(d.page) ? d.page : PAGES[d.type] || 'alertes' } }),
    self.navigator.setAppBadge?.().catch(() => {}),
    self.clients.matchAll({ type: 'window' }).then((l) => l.forEach((c) => c.postMessage('actualiser'))),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const page = e.notification.data?.page || 'alertes';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (l) => {
    if (l[0]) { l[0].postMessage({ page }); return l[0].focus(); }
    return self.clients.openWindow(`./#${page}`);
  }));
});
