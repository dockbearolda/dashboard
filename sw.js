/* L'APPLI RÉPONSES EST PARTIE (15/12/2026, Charlie : « les réponses doivent apparaître dans les bulles directement »).
 *
 * Ce fichier ne sert plus qu'à défaire l'ancien service worker de reponses.html, encore installé sur les téléphones :
 * il se désinscrit dès qu'il est relu, ce qui coupe aussi l'abonnement push (plus de notification qui mènerait à une page
 * disparue). Aucun cache, aucune interception du réseau. À retirer une fois les téléphones passés (quelques semaines).
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()));
