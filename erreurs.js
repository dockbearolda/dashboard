/* LES ERREURS DES APPLIS, REMONTÉES (12/12/2026, T3 : « remontée des erreurs centralisée »).
   Une erreur JavaScript que personne n'attrape, ou une promesse rejetée sans suite, part au Dashboard
   (POST /api/erreurs, sur l'adresse de ce fichier). On les lit sur olda.myolda.com/erreurs.
   Rien ne s'affiche à l'écran de l'appli : elle continue comme avant.
   - Chargé par barre.js dans chaque appli (barre.js retient les erreurs d'avant son arrivée, voir plus bas),
     et directement par le Dashboard.
   - Cinq envois au plus par page ouverte, et la même erreur une seule fois.
   - Ni « Script error. » (l'erreur d'un script d'un autre site, sans aucun détail), ni les extensions du navigateur.
   - Une erreur attrapée qui mérite d'être vue : window.oldaErreurs.signaler(err, 'ce qu'on faisait'). */
(function () {
  if (window.oldaErreurs) return;
  var ici = (document.currentScript && document.currentScript.src) || 'https://olda-dashboard.dockbear.workers.dev/erreurs.js';
  var FIN = new URL('/api/erreurs', ici).href;
  var MAX = 5, envois = 0, vues = {};
  var BRUIT = /^(uncaught )?(script error\.?$|resizeobserver loop)/i;
  var EXTENSION = /(chrome|moz|safari(-web)?)-extension:\/\//;

  function bout(x, n) { x = x == null ? '' : String(x); return x.length > n ? x.slice(0, n) : x; }
  function poste() { try { return localStorage.getItem('olda_poste') || ''; } catch (_) { return ''; } }

  function envoyer(type, message, source, ligne, pile) {
    message = bout(message, 300).trim();
    source = bout(source, 200);
    pile = bout(pile, 2000);
    if (!message || BRUIT.test(message) || EXTENSION.test(source) || EXTENSION.test(pile)) return;
    var cle = type + '|' + message + '|' + source + '|' + ligne;
    if (vues[cle] || envois >= MAX) return;
    vues[cle] = 1; envois++;
    var corps = JSON.stringify({
      type: type, page: location.origin + location.pathname, titre: bout(document.title, 80),
      message: message, source: source, ligne: ligne || 0, pile: pile,
      poste: poste(), navigateur: bout(navigator.userAgent, 200)
    });
    // sendBeacon part même si la page se ferme ; text/plain : pas de pré-vol CORS.
    try { if (navigator.sendBeacon && navigator.sendBeacon(FIN, new Blob([corps], { type: 'text/plain' }))) return; } catch (_) {}
    try { fetch(FIN, { method: 'POST', body: corps, mode: 'no-cors', keepalive: true }).catch(function () {}); } catch (_) {}
  }

  function traiter(e) {
    if (e.type === 'unhandledrejection') {
      var r = e.reason;
      if (r && r.name === 'AbortError') return;   // une requête qu'on a annulée exprès
      envoyer('promesse', r && r.message ? r.message : r, '', 0, r && r.stack);
      return;
    }
    envoyer('erreur', e.message || (e.error && e.error.message), e.filename, e.lineno, e.error && e.error.stack);
  }

  addEventListener('error', traiter);
  addEventListener('unhandledrejection', traiter);

  // Celles qui sont arrivées avant ce fichier, retenues par barre.js (son tampon), puis il nous laisse la main.
  if (typeof window.__oldaErreursLacher === 'function') {
    var avant = window.__oldaErreursLacher() || [];
    for (var i = 0; i < avant.length; i++) traiter(avant[i]);
  }

  window.oldaErreurs = {
    signaler: function (err, contexte) {
      var m = err && err.message ? err.message : err;
      envoyer('signalee', (contexte ? contexte + ' : ' : '') + m, '', 0, err && err.stack);
    }
  };
})();
