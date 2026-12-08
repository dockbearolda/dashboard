/* LE PUSH SUR LE TÉLÉPHONE (08/12/2026, Charlie : « toute réponse de client, de validation de devis ou de BAT,
 * Loïc veut tout recevoir sur l'app mobile et pouvoir répondre rapidement »).
 *
 * Le service worker de l'appli Réponses (reponses.html, installée sur l'écran d'accueil de l'iPhone). Il ne fait que
 * deux choses : montrer la notification que BAT Studio envoie (worker/webpush.js), et ouvrir la page au toucher.
 * Aucun cache, aucune interception du réseau : le Dashboard reste servi tel quel (mise-a-jour.js).
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { corps: e.data ? e.data.text() : '' }; }
  // iOS coupe le push d'une appli qui reçoit un message sans le montrer : on montre toujours quelque chose.
  e.waitUntil(self.registration.showNotification(d.titre || 'OLDA', {
    body: d.corps || 'Un client a répondu.',
    tag: d.tag || undefined,
    icon: '/icones/icone-192.png',
    data: { url: d.url || '/reponses.html' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/reponses.html', self.location.origin).href;
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const meme = fenetres.find(c => new URL(c.url).pathname === new URL(url).pathname);
    if (meme) { meme.postMessage({ ouvrir: new URL(url).hash.slice(1) }); return meme.focus(); }
    return self.clients.openWindow(url);
  })());
});
