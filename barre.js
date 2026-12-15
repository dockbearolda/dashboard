/* LE BOUT DE LA BARRE OLDA (21/11/2026, Charlie : « en haut de chaque app une
   roue dentée pour les réglages et une double flèche pour faire apparaître la
   page en grand ; sur chaque app on trouve les réglages au même endroit »).

   Chaque appli finit sa barre par la roue (`.ob-reglages`, ses propres
   réglages) puis la double flèche (`.ob-grand`). Ce fichier, source unique,
   donne vie à la double flèche :
   - dans le Dashboard, si l'appli est son planning (il répond { olda: 'hub' }),
     elle agrandit le cadre du Dashboard ;
   - ailleurs, elle met la page en plein écran (Échap ou la flèche la rend).
   Et, dans un cadre du Dashboard (25/11/2026, « un seul onglet ») : un lien
   « nouvel onglet » de l'appli ne fait plus naître une fenêtre ; le Dashboard
   l'ouvre dans l'onglet de l'appli visée (ou l'onglet du navigateur de ce site).
   Et LA NAVIGATION OLDA (02/12/2026) : Retour, le menu « OLDA » de toutes les apps, l'accueil de l'appli
   et le fil d'Ariane (oldaFil.poser) — voir plus bas.
   Chargé par chaque appli : <script src="https://olda-dashboard.dockbear.workers.dev/barre.js" defer></script> */
(function () {
  if (window.__obBarre) return;
  window.__obBarre = true;
  // LA MISE À JOUR TOUTE SEULE (07/12/2026) : chaque appli suit ses publications et celles du Dashboard, sans
  // qu'on ferme et rouvre l'appli (mise-a-jour.js, à côté de ce fichier).
  if (!window.oldaMiseAJour) {
    var mj = document.createElement('script');
    mj.src = new URL('mise-a-jour.js', (document.currentScript && document.currentScript.src) || 'https://olda-dashboard.dockbear.workers.dev/barre.js').href;
    mj.defer = true; document.head.appendChild(mj);
  }
  // LE CACHE DES FEUILLES (12/12/2026) : pendant une heure ce soir-là, les .css du Dashboard sont partis en
  // stale-while-revalidate, et Chrome a pu en garder une vieille copie sans jamais la redemander. Une fois par
  // poste et par appli, on les recharge (la page suivante a la bonne version). À retirer après le 26/12/2026.
  try {
    if (!localStorage.getItem('olda-cache-css-1212') && window.fetch) {
      var feuilles = [].filter.call(document.querySelectorAll('link[rel~="stylesheet"][href]'), function (l) {
        return /^https:\/\/(olda-dashboard\.dockbear\.workers\.dev|olda\.myolda\.com)\/[^?#]*\.css([?#]|$)/.test(l.href);
      });
      Promise.all(feuilles.map(function (l) { return fetch(l.href, { cache: 'reload', mode: 'no-cors', credentials: 'include' }); }))
        .then(function () { localStorage.setItem('olda-cache-css-1212', '1'); }, function () {});
    }
  } catch (e) {}
  // LES ERREURS (12/12/2026) : celles de l'appli partent au Dashboard (erreurs.js, à côté de ce fichier). En attendant
  // qu'il arrive, on retient ici celles du démarrage ; erreurs.js les reprend et nous laisse la main.
  if (!window.oldaErreurs && !window.__oldaErreursLacher) {
    var tampon = [];
    var retenir = function (e) { if (tampon.length < 20) tampon.push(e); };
    addEventListener('error', retenir); addEventListener('unhandledrejection', retenir);
    window.__oldaErreursLacher = function () {
      removeEventListener('error', retenir); removeEventListener('unhandledrejection', retenir);
      window.__oldaErreursLacher = null;
      return tampon;
    };
    var er = document.createElement('script');
    er.src = new URL('erreurs.js', (document.currentScript && document.currentScript.src) || 'https://olda-dashboard.dockbear.workers.dev/barre.js').href;
    er.defer = true; document.head.appendChild(er);
  }
  var GRAND = '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>';
  var PETIT = '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>';
  var OK = /^(https:\/\/dockbearolda\.github\.io|https:\/\/olda\.myolda\.com|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
  var cadre = window.parent !== window;
  var dash = null, maxed = false;
  var doc = document, racine = doc.documentElement;
  // PLUS DE BARRE D'APPLI DANS LE DASHBOARD (12/12/2026, Charlie : « ces barres ne servent à rien et prennent de la place »).
  // Ouverte en onglet du Dashboard (son cadre est posé directement dans la page olda.myolda.com), l'appli n'a plus sa barre :
  // la barre d'onglets du Dashboard porte déjà son nom, la recherche, les réglages, Agrandir… et maintenant le fil d'Ariane,
  // dans l'onglet (« Collections › Été 2026 › Tee-shirt », voir annoncerFil). Seule dans un onglet du navigateur, elle la garde.
  var origines = cadre && location.ancestorOrigins;
  var dansDashboard = !!(origines && origines.length === 1 && /^(https:\/\/olda\.myolda\.com|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(origines[0]));
  // Les réglages de l'appli, que la roue du Dashboard ouvre : marqués data-ob-reglages, ou la roue de sa barre.
  var REGLAGES = '[data-ob-reglages], .ob-barre .ob-reglages, .ob-barre .nav-reglages';

  function plein() { return !!(doc.fullscreenElement || doc.webkitFullscreenElement); }
  function possible() { return !!(dash || doc.fullscreenEnabled || doc.webkitFullscreenEnabled); }
  function maj() {
    var on = dash ? maxed : plein(), mot = on ? 'Réduire' : 'Agrandir';
    var boutons = doc.querySelectorAll('.ob-grand');
    for (var i = 0; i < boutons.length; i++) {
      var b = boutons[i], svg = b.querySelector('svg');
      b.hidden = !possible();
      b.setAttribute('aria-label', mot); b.title = mot;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (svg) svg.innerHTML = on ? PETIT : GRAND;
    }
  }
  doc.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('.ob-grand');
    if (!b) return;
    if (dash) { window.parent.postMessage({ olda: 'hub-grow' }, dash); return; }
    try {
      if (plein()) (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
      else (racine.requestFullscreen || racine.webkitRequestFullscreen).call(racine);
    } catch (_) {}
  });
  doc.addEventListener('fullscreenchange', maj);
  doc.addEventListener('webkitfullscreenchange', maj);
  addEventListener('message', function (e) {
    if (!cadre || e.source !== window.parent || !OK.test(e.origin) || !e.data || e.data.olda !== 'hub') return;
    dash = e.origin; maxed = !!e.data.maxed; maj();
  });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', maj); else maj();
  // Une appli posée plus tard (le Logo Maker monte sa barre en JS) : on revoit au premier besoin.
  new MutationObserver(function () { if (doc.querySelector('.ob-grand:not([aria-pressed])')) maj(); })
    .observe(racine, { childList: true, subtree: true });
  // Le Dashboard autour (Chrome, Safari : location.ancestorOrigins ; sans, rien ne change).
  var autour = cadre && location.ancestorOrigins && location.ancestorOrigins[0];
  if (autour && OK.test(autour)) doc.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = null, chemin = e.composedPath ? e.composedPath() : [e.target];
    for (var i = 0; i < chemin.length && !a; i++) if (chemin[i].tagName === 'A' && chemin[i].href) a = chemin[i];
    if (!a || a.hasAttribute('download') || (a.getAttribute('target') || '').toLowerCase() !== '_blank') return;
    if (a.protocol !== 'https:' && a.protocol !== 'http:') return;
    e.preventDefault();
    window.parent.postMessage({ olda: 'ouvrir', url: a.href }, autour);
  });

  // UNE SEULE RECHERCHE, CELLE DU DASHBOARD (30/11/2026, Charlie : « la barre de recherche en haut recherche
  // sur l'onglet ouvert […] supprimer toutes les fonctions recherche de chaque site »).
  // Chaque appli marque SA recherche de page : `data-ob-recherche` sur le champ ou son enveloppe (le premier
  // visible gagne), et, si sa roue vit dans cette même rangée, `data-ob-reglages` sur la roue.
  // Ouverte dans le Dashboard sur grand écran, l'appli reçoit { olda:'recherche-prise', on:true } : son champ
  // disparaît (html.ob-recherche-prise), c'est le champ de la barre d'onglets du Dashboard qui le remplit.
  // Seule (téléphone, onglet du navigateur), rien ne change : elle garde sa recherche.
  //   appli → Dashboard : { olda:'recherche', ok, placeholder, q, reglages } à chaque changement d'écran
  //   Dashboard → appli : 'recherche-prise' {on}, 'chercher' {q}, 'chercher-touche' {key}, 'reglages'
  var cible = autour && OK.test(autour) ? autour : null;
  if (cadre) {
    var style = doc.createElement('style');
    style.textContent = 'html.ob-recherche-prise [data-ob-recherche]{display:none!important}';
    (doc.head || racine).appendChild(style);
    var champ = function () {
      var zones = doc.querySelectorAll('[data-ob-recherche]');
      for (var i = 0; i < zones.length; i++) {
        var z = zones[i], p = z.parentElement, c = z.matches('input') ? z : z.querySelector('input');
        if (c && p && p.getClientRects().length) return c;   // son cadre est à l'écran (le champ, lui, peut être caché par nous)
      }
      return doc.querySelector('input[data-ob-ici]');   // la recherche de l'appli vaut sur tous ses écrans
    };
    var dit = '', prevu = false;
    var annoncer = function () {
      prevu = false;
      var o = dash || cible; if (!o) return;
      // ici : la recherche de l'appli (oldaTrouver.ici, recherche.js) montre son propre menu sous le champ du Dashboard.
      var c = champ(), m = JSON.stringify({ olda: 'recherche', ok: !!c, ici: !!(c && c.hasAttribute('data-ob-ici')), placeholder: c ? c.placeholder : '', q: c ? c.value : '', reglages: !!doc.querySelector(REGLAGES) });
      if (m !== dit) { dit = m; window.parent.postMessage(JSON.parse(m), o); }
      annoncerFil();   // un titre de barre qui change (« Mon stock ») : l'onglet suit
    };
    var bientot = function () { if (!prevu) { prevu = true; requestAnimationFrame(annoncer); } };
    new MutationObserver(bientot).observe(racine, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    doc.addEventListener('input', function (e) { if (e.target && e.target.closest && e.target.closest('[data-ob-recherche]')) bientot(); }, true);
    addEventListener('message', function (e) {
      if (e.source !== window.parent || !OK.test(e.origin) || !e.data) return;
      var t = e.data.olda, c;
      if ((t === 'hub' || t === 'recherche-prise') && !cible) { cible = e.origin; bientot(); }
      if (t === 'recherche-prise') racine.classList.toggle('ob-recherche-prise', !!e.data.on);
      else if (t === 'chercher' && (c = champ()) && typeof e.data.q === 'string') {
        c.value = e.data.q;
        c.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (t === 'chercher-touche' && (c = champ()) && /^(ArrowUp|ArrowDown|Enter|Escape)$/.test(e.data.key)) {
        c.dispatchEvent(new KeyboardEvent('keydown', { key: e.data.key, bubbles: true, cancelable: true }));
      } else if (t === 'reglages' && (c = doc.querySelector(REGLAGES))) c.click();
      else if (t === 'fil-aller' && typeof e.data.i === 'number') allerMaillon(e.data.i);
    });
    // ⌘K / Ctrl K dans l'appli : le champ du Dashboard (le sien est caché).
    doc.addEventListener('keydown', function (e) {
      if (!racine.classList.contains('ob-recherche-prise') || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || (e.key || '').toLowerCase() !== 'k') return;
      e.preventDefault(); e.stopImmediatePropagation();
      window.parent.postMessage({ olda: 'chercher-focus' }, dash || cible);
    }, true);
    bientot();
  }

  // ===========================================================================
  // LA NAVIGATION OLDA (02/12/2026, Charlie : « un énorme problème de fil d'Ariane, les gens galèrent ;
  // naviguer très facilement dans toutes les apps, retourner en arrière, retourner à l'accueil de l'app »).
  // Une seule navigation, la même dans les 12 applis, posée ici sur la barre (.ob-barre .ob-marque) :
  //
  //   [‹]  Dashboard ⌄  Nom de l'appli  ›  Client  ›  Projet
  //    │     │          │              └ le fil : chaque maillon y ramène, le dernier est « ici »
  //    │     │          └ l'accueil de l'appli (un clic, d'où que l'on soit)
  //    │     └ toutes les apps, et le Dashboard (un clic, une app)
  //    └ Retour : TOUJOURS au même endroit, remonte d'un niveau ; à l'accueil de l'appli, le Dashboard
  //
  // L'appli dit où l'on est (le reste est automatique) :
  //   oldaFil.poser([{ nom: 'ACME Sàrl', aller: () => … }, { nom: 'Tenues été' }])
  //     — sous l'accueil de l'appli, SANS le répéter ; [] = l'accueil. `aller` (ou `href`) rend un maillon
  //       cliquable ; le dernier est l'endroit où l'on est. (`label` est lu comme `nom`.)
  //   oldaFil.accueil(() => …)   — ce que fait « accueil de l'appli » (sinon : son bouton .ob-app à elle,
  //       sinon l'adresse de l'appli sans ?… ni #…).
  //   Le fil se pose dans [data-ob-chemin] s'il existe, sinon juste après la marque.
  // Une appli qui ne pose pas de fil garde tout de même Retour (l'historique de SON cadre quand le
  // navigateur le sait, sinon son accueil, puis le Dashboard), le menu OLDA et l'accueil.
  // Dans le Dashboard : Retour au Dashboard = l'onglet Planning ; une app du menu s'ouvre dans son onglet.
  // DEPUIS LE 12/12/2026, dans le Dashboard, la barre est masquée et ce fil se lit dans l'onglet (annoncerFil) ;
  // cette barre ne se voit plus que dans un onglet du navigateur.
  // ===========================================================================
  var DASH = 'https://olda.myolda.com/';
  var ICI_SCRIPT = (doc.currentScript && doc.currentScript.src) || 'https://olda-dashboard.dockbear.workers.dev/barre.js';
  var CHEVRON_G = '<path d="m15 18-6-6 6-6"/>';
  var VERS_BAS = '<path d="m6 9 6 6 6-6"/>';
  var MAISON = '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
  var svg = function (inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + inner + '</svg>'; };
  var fil = null;               // null : l'appli ne dit rien ; [] : son accueil ; [maillons] : plus bas
  var accueilFn = null;
  var nav = null;               // { barre, retour, olda, app, appAElle, chemin }
  var apps = null, appsDash = false, appsEnCours = null, appsEchec = false, ici = null;
  var accueilUrl = location.origin + location.pathname;
  var dashOrigine = function () { return dash || cible || (autour && OK.test(autour) ? autour : null); };
  var dansDash = function () { return cadre && !!dashOrigine(); };

  function nomApp() {
    var m = nav && nav.app;
    return (m && m.textContent.trim()) || doc.title || 'l\'appli';
  }
  function versDashboard() {
    if (dansDash()) { window.parent.postMessage({ olda: 'dashboard' }, dashOrigine()); return; }
    if (cadre) { try { window.top.location.href = DASH; return; } catch (_) {} }
    location.href = DASH;
  }
  function allerAccueil() {
    fermerApps();
    if (accueilFn) { accueilFn(); return; }
    if (nav && nav.appAElle) { nav.app.click(); return; }
    location.href = accueilUrl;
  }
  function suivre(m) {
    if (typeof m.aller === 'function') m.aller();
    else if (m.href) location.href = m.href;
  }
  // Où mène Retour, maintenant.
  function cibleRetour() {
    if (fil) {
      for (var i = fil.length - 2; i >= 0; i--) if (fil[i].aller || fil[i].href) return { nom: fil[i].nom, go: suivre.bind(null, fil[i]) };
      if (fil.length) return { nom: nomApp(), go: allerAccueil };
      return { nom: 'Dashboard', go: versDashboard };
    }
    // Sans fil : l'historique de CE cadre (l'API Navigation ne voit que les pas faits dans l'appli).
    if (window.navigation && window.navigation.canGoBack) return { nom: null, go: function () { history.back(); } };
    if (location.pathname !== new URL(accueilUrl).pathname || location.search) return { nom: nomApp(), go: allerAccueil };
    return { nom: 'Dashboard', go: versDashboard };
  }
  function majRetour() {
    if (!nav) return;
    var c = cibleRetour(), mot = c.nom ? 'Retour à ' + c.nom : 'Retour';
    if (c.nom === 'Dashboard') mot = 'Retour au Dashboard';
    if (nav.retour) { nav.retour.setAttribute('aria-label', mot); nav.retour.title = mot; }
  }

  // ---- Le fil
  function rendreFil() {
    if (!nav) return;
    var profond = !!(fil && fil.length);
    nav.barre.toggleAttribute('data-ob-profond', profond);
    if (nav.app) { if (profond || fil === null) nav.app.removeAttribute('aria-current'); else nav.app.setAttribute('aria-current', 'page'); }
    if (fil !== null) {
      var ch = nav.chemin;
      if (!ch || !ch.isConnected) {
        ch = nav.barre.querySelector('[data-ob-chemin]');
        if (!ch) {
          ch = doc.createElement('nav');
          var apres = nav.barre.querySelector('.ob-filet') || nav.marque;
          apres.parentNode.insertBefore(ch, apres.nextSibling);
        }
        ch.classList.add('ob-chemin');
        ch.setAttribute('aria-label', 'Fil d\'Ariane');
        nav.chemin = ch;
      }
      var ol = doc.createElement('ol');
      fil.forEach(function (m, i) {
        var li = doc.createElement('li'), dernier = i === fil.length - 1, n;
        // TOUT LE FIL SE CLIQUE (05/12/2026, Charlie) : chaque maillon est un bouton, le dernier compris. Un maillon que
        // l'appli n'a pas relié (ni `aller` ni `href`) ne reste pas mort : le dernier remonte en haut de l'écran, les
        // autres mènent à l'accueil de l'appli, le niveau au-dessus qu'on est sûr de connaître.
        n = doc.createElement('button'); n.type = 'button'; n.className = 'ob-maillon' + (dernier ? ' ob-ici' : '');
        if (dernier) n.setAttribute('aria-current', 'page');
        n.onclick = m.aller || m.href ? suivre.bind(null, m) : dernier ? function () { window.scrollTo({ top: 0, behavior: 'smooth' }); } : allerAccueil;
        n.textContent = m.nom;
        n.title = m.titre || m.nom;
        li.appendChild(n); ol.appendChild(li);
      });
      ch.replaceChildren(ol);
      ch.hidden = !fil.length;
    }
    majRetour();
    annoncerFil();
  }

  // ---- Le fil, dans l'onglet du Dashboard (12/12/2026) : la barre de l'appli est masquée, l'onglet porte
  //   [icône] Nom de l'appli › Client › Projet
  // Le nom ramène à l'accueil de l'appli, chaque maillon à son niveau, comme dans la barre.
  //   appli → Dashboard : { olda:'fil', maillons:[noms] }   Dashboard → appli : { olda:'fil-aller', i }  (i = -1 : l'accueil)
  // Une appli qui ne pose pas de fil mais écrit l'écran dans sa barre (« .ob-titre b », Matières laser : « Mon stock ») :
  // ce titre devient le seul maillon.
  var filDit = null;
  function titreBarre() {
    var b = doc.querySelector('.ob-barre .ob-titre b'), t = b && b.textContent.trim();
    return t && t !== 'Accueil' ? [{ nom: t }] : [];
  }
  function filMontre() { return fil !== null ? fil : titreBarre(); }
  function annoncerFil() {
    var o = dashOrigine();
    if (!o || !dansDashboard) return;
    var noms = racine.classList.contains('ob-sans-barre') ? filMontre().map(function (m) { return m.nom; }) : [];
    var m = JSON.stringify(noms);
    if (m === filDit) return;
    filDit = m;
    window.parent.postMessage({ olda: 'fil', maillons: noms }, o);
  }
  function allerMaillon(i) {
    // Le nom de l'onglet : l'accueil, si l'appli en a un à elle ou si l'on est plus bas (jamais un rechargement pour rien).
    if (i < 0) { if (filMontre().length || accueilFn || (nav && nav.appAElle)) allerAccueil(); return; }
    var l = filMontre(), m = l[i];
    if (!m) return;
    if (m.aller || m.href) suivre(m);
    else if (i === l.length - 1) window.scrollTo({ top: 0, behavior: 'smooth' });
    else allerAccueil();
  }

  // ---- La barre est-elle encore utile, ouverte dans le Dashboard ? Non, si elle ne porte que ce que le Dashboard
  // montre déjà (le nom, le fil, le titre de l'écran, la roue, Agrandir). Oui, tant qu'elle porte un outil à elle
  // (« Générer » du BAT, la bascule Trotec / MO240…) : on la garde, rien ne se perd ; data-ob-garder la garde aussi.
  var BARRE_STANDARD = '.ob-marque, .ob-fil, .ob-filet, .ob-titre, .ob-chemin, [data-ob-chemin], .tb-espace, .ob-hors-ligne, script, style, template';
  var OUTIL_STANDARD = '.ob-reglages, [data-ob-reglages], .nav-reglages, .ob-grand';
  function barreInutile(barre) {
    if (barre.hasAttribute('data-ob-garder')) return false;
    if (barre.querySelectorAll('.ob-marque :is(button, a):not(.ob-olda)').length > 1) return false;   // deux vues au nom (Collections, Commande DTF)
    return [].every.call(barre.children, function (c) {
      if (c.matches(BARRE_STANDARD) || c.matches(OUTIL_STANDARD)) return true;
      return c.matches('.ob-bout, .ob-actions') && [].every.call(c.children, function (o) { return o.matches(OUTIL_STANDARD); });
    });
  }

  // ---- Le menu « OLDA » : le Dashboard et toutes les apps
  var menu = null, popoverOk = typeof HTMLElement !== 'undefined' && HTMLElement.prototype.hasOwnProperty('popover');
  function chargerScript(src) {
    return new Promise(function (ok, ko) { var s = doc.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; (doc.head || racine).appendChild(s); });
  }
  // Les pictogrammes (icones-apps.js, à côté de ce fichier) et, hors du Dashboard, les raccourcis publiés
  // (ceux de tout le monde) : au premier besoin seulement (survol ou ouverture du menu).
  var app_ = function (s) { return { name: String(s.name || ''), url: s.url, img: typeof s.img === 'string' ? s.img : '', icon: String(s.icon || ''), color: String(s.color || '') }; };
  function chargerApps() {
    if (appsEnCours) return appsEnCours;
    var base = new URL('.', ICI_SCRIPT).href;
    appsEnCours = Promise.all([
      apps ? null : fetch(base + 'shortcuts.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return null; }),
      window.oldaIconesApps ? null : chargerScript(base + 'icones-apps.js').catch(function () {})
    ]).then(function (r) {
      // Le Dashboard a répondu entre-temps : sa liste (celle de la personne au poste) gagne.
      if (!appsDash && r[0]) apps = (r[0].shortcuts || []).filter(function (s) { return !Array.isArray(s.pour) && typeof s.url === 'string' && /^https?:/.test(s.url); }).map(app_);
      appsEchec = !apps;
      if (appsEchec) appsEnCours = null;   // hors ligne : on réessaie à la prochaine ouverture
    });
    return appsEnCours;
  }
  // L'appli où l'on est : le raccourci du même site dont le chemin est le plus long.
  function estIci(url) {
    if (ici) return url === ici;
    try {
      var u = new URL(url), best = -1, gagnant = null;
      (apps || []).forEach(function (a) {
        var v; try { v = new URL(a.url); } catch (_) { return; }
        if (v.origin === location.origin && location.pathname.indexOf(v.pathname) === 0 && v.pathname.length > best) { best = v.pathname.length; gagnant = a.url; }
      });
      return gagnant === u.href || gagnant === url;
    } catch (_) { return false; }
  }
  // Le pictogramme : un nom pris dans NOTRE jeu (jamais un dessin venu d'ailleurs), sinon l'initiale.
  function icone(a) {
    var I = window.oldaIconesApps, b = doc.createElement('span'), c = a.maison ? ['#6b8191', '#384c5b'] : (I && (I.COLORS[a.color] || I.COLORS.ardoise)) || ['#7b8ba1', '#1e293b'];
    var trace = a.maison ? MAISON : I && Object.prototype.hasOwnProperty.call(I.ICONS, a.icon) ? I.ICONS[a.icon] : '';
    b.className = 'ob-ico';
    b.style.setProperty('--c-hi', c[0]); b.style.setProperty('--c-lo', c[1]);
    var initiale = (a.name || '?').trim().charAt(0).toUpperCase();
    if (a.img && /^(https:|data:image\/)/.test(a.img)) {
      var im = new Image(); im.alt = ''; im.decoding = 'async';
      im.onerror = function () { im.remove(); b.textContent = initiale; };   // image refusée (CSP) ou partie : l'initiale
      im.src = a.img; b.appendChild(im);
    }
    else if (trace) b.innerHTML = svg(trace);
    else b.textContent = initiale;
    return b;
  }
  function ligne(a, cls) {
    var l = doc.createElement('a'); l.className = 'ob-app-l' + (cls ? ' ' + cls : ''); l.href = a.url;
    var n = doc.createElement('span'); n.className = 'ob-app-n'; n.textContent = a.name || a.url;
    l.append(icone(a), n);
    if (a.note) { var s = doc.createElement('span'); s.className = 'ob-app-note'; s.textContent = a.note; l.appendChild(s); }
    return l;
  }
  function remplirMenu() {
    var liste = doc.createElement('div'); liste.className = 'ob-apps-l';
    var d = ligne({ name: 'Dashboard', url: DASH, maison: true, note: dansDash() ? 'Planning' : '' }, 'ob-app-dash');
    d.onclick = function (e) { if (modif(e)) return; e.preventDefault(); fermerApps(); versDashboard(); };
    liste.appendChild(d);
    var filet = doc.createElement('div'); filet.className = 'ob-apps-filet'; filet.setAttribute('aria-hidden', 'true'); liste.appendChild(filet);
    if (!apps) { var att = doc.createElement('p'); att.className = 'ob-apps-att'; att.textContent = appsEchec ? 'Les apps ne se chargent pas (connexion ?).' : 'Chargement des apps…'; liste.appendChild(att); }
    (apps || []).forEach(function (a) {
      var l = ligne(a);
      if (estIci(a.url)) { l.setAttribute('aria-current', 'page'); var t = doc.createElement('span'); t.className = 'ob-app-note'; t.textContent = 'Ici'; l.appendChild(t); }
      l.onclick = function (e) {
        if (modif(e)) return;
        e.preventDefault(); fermerApps();
        if (l.getAttribute('aria-current') === 'page') { allerAccueil(); return; }
        if (dansDash()) window.parent.postMessage({ olda: 'ouvrir', url: a.url }, dashOrigine());
        else location.href = a.url;
      };
      liste.appendChild(l);
    });
    menu.replaceChildren(liste);
  }
  function modif(e) { return e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey; }
  function placerMenu() {
    var r = nav.olda.getBoundingClientRect(), w = Math.min(340, innerWidth - 24);
    menu.style.left = Math.max(12, Math.min(r.left - 8, innerWidth - w - 12)) + 'px';
    menu.style.top = Math.round(r.bottom + 6) + 'px';
    menu.style.width = w + 'px';
    menu.style.maxHeight = Math.max(200, Math.min(560, innerHeight - r.bottom - 18)) + 'px';
  }
  function menuOuvert() { return !!menu && (popoverOk ? menu.matches(':popover-open') : !menu.hidden); }
  function ouvrirApps() {
    if (!menu) {
      menu = doc.createElement('nav'); menu.className = 'ob-apps'; menu.id = 'ob-apps'; menu.setAttribute('aria-label', 'Toutes les apps');
      if (popoverOk) { menu.popover = 'auto'; menu.addEventListener('toggle', function (e) { nav.olda.setAttribute('aria-expanded', e.newState === 'open' ? 'true' : 'false'); }); }
      else menu.hidden = true;
      menu.addEventListener('keydown', clavierMenu);
      doc.body.appendChild(menu);
    }
    remplirMenu(); placerMenu();
    if (popoverOk) menu.showPopover(); else { menu.hidden = false; nav.olda.setAttribute('aria-expanded', 'true'); }
    var premier = menu.querySelector('[aria-current="page"]') || menu.querySelector('a');
    if (premier) premier.focus({ preventScroll: true });
    if (!apps || !window.oldaIconesApps) chargerApps().then(function () { if (menuOuvert()) { remplirMenu(); var a = menu.querySelector('[aria-current="page"]') || menu.querySelector('a'); if (a) a.focus({ preventScroll: true }); } });
  }
  function fermerApps(rendreFocus) {
    if (!menuOuvert()) return;
    if (popoverOk) menu.hidePopover(); else { menu.hidden = true; nav.olda.setAttribute('aria-expanded', 'false'); }
    if (rendreFocus) nav.olda.focus({ preventScroll: true });
  }
  function clavierMenu(e) {
    var liens = [].slice.call(menu.querySelectorAll('a')), k = liens.indexOf(doc.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var n = liens.length; if (!n) return;
      liens[(k + (e.key === 'ArrowDown' ? 1 : -1) + n) % n].focus();
    } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); liens[e.key === 'Home' ? 0 : liens.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); fermerApps(true); }
    else if (e.key === 'Tab') { e.preventDefault(); fermerApps(true); }
  }
  if (!popoverOk) doc.addEventListener('pointerdown', function (e) {
    if (menuOuvert() && !menu.contains(e.target) && !nav.olda.contains(e.target)) fermerApps();
  }, true);
  addEventListener('resize', function () { if (menuOuvert()) placerMenu(); });

  // ---- La pose sur la barre de l'appli
  function installer() {
    var barre = doc.querySelector('.ob-barre'), marque = barre && barre.querySelector('.ob-marque');
    if (!marque || barre.__obNav) return;
    barre.__obNav = true;
    var retour = null;   // pas de flèche : le fil commence directement par le nom de l'appli (06/12/2026, Charlie)
    // « OLDA » : le menu de toutes les apps (⌘/Ctrl-clic : le Dashboard dans un onglet, comme un lien).
    var olda = marque.querySelector('.ob-olda');
    if (olda) olda.remove();   // ni maison ni « Dashboard » : le fil commence par le nom de l'appli
    olda = null;
    // Le nom de l'appli : son accueil. Un bouton à elle (BAT Studio) garde son geste.
    var app = marque.querySelector('.ob-app') || marque.querySelector(':scope > span');
    var aElle = !!(app && app.matches('button, a'));
    if (app && !aElle) {
      // le <span> d'origine passe DANS le bouton : une appli qui le renomme plus tard (« .ob-marque span ») le trouve encore
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'ob-app';
      app.replaceWith(b); b.appendChild(app); app = b;
      b.addEventListener('click', allerAccueil);
    }
    if (app) {
      app.classList.add('ob-app');
      app.addEventListener('pointerenter', function () { app.title = 'Accueil de ' + nomApp(); });
    }
    nav = { barre: barre, marque: marque, retour: retour, olda: olda, app: app, appAElle: aElle, chemin: null };
    var d = marque.getAttribute('data-ob-accueil');
    if (d) { try { accueilUrl = new URL(d, location.href).href; } catch (_) {} }
    racine.classList.toggle('ob-sans-barre', dansDashboard && barreInutile(barre));
    rendreFil();
  }
  var style = doc.createElement('style');
  style.id = 'ob-nav';
  style.textContent = [
    // Dans le Dashboard, sans barre : la page commence tout en haut (l'ossature .olda-coque n'a plus que sa rangée de colonnes).
    'html.ob-sans-barre .ob-barre{display:none!important}',
    'html.ob-sans-barre{--barre-h:0px}',
    'html.ob-sans-barre .olda-coque{grid-template-rows:minmax(0,1fr)}',
    '.ob-retour{flex:none;box-sizing:border-box;display:inline-grid;place-items:center;width:44px;height:44px;margin:0 -8px 0 -10px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--ink,#202930);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s}',
    '.ob-retour svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}',
    '.ob-retour:active{background:var(--press,rgba(74,98,116,.12))}',
    '.ob-retour:focus-visible,.ob-olda:focus-visible,.ob-marque .ob-app:focus-visible,.ob-maillon:focus-visible,.ob-app-l:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}',
    '.ob-marque{align-items:center!important}',
    '.ob-barre>.ob-olda{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:2px;min-height:44px;min-width:44px;padding:0 6px 0 8px;margin:0 2px 0 0;border-radius:10px;color:var(--muted,#4e5d69);text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s}',
    '.ob-olda-i{display:inline-grid;place-items:center}',
    '.ob-olda-i svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.ob-olda .ob-olda-v{flex:none;width:14px;height:14px;fill:none;stroke:var(--faint,#63717d);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s}',
    '.ob-olda[aria-expanded="true"]{background:var(--duck-voile,rgba(74,98,116,.08))}',
    '.ob-olda[aria-expanded="true"] .ob-olda-v{transform:rotate(180deg)}',
    '.ob-marque .ob-app{display:inline-block;min-height:44px;max-width:220px;margin:0 0 0 -4px;padding:0 8px;border:0;border-radius:10px;background:none;font:inherit;line-height:44px;color:var(--muted,#4e5d69);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s,color .15s}',
    '.ob-marque .ob-app span{color:inherit}',
    '.ob-marque .ob-app[aria-current="page"]{color:var(--ink,#202930);font-weight:600}',
    '.ob-chemin{display:flex;align-items:center;flex:0 1 auto;min-width:0;height:44px;overflow:hidden;font-size:var(--fs-note,14px)}',
    '.ob-chemin[hidden]{display:none!important}',
    '.ob-chemin ol{display:flex;align-items:center;min-width:0;margin:0;padding:0;list-style:none}',
    '.ob-chemin li{display:flex;align-items:center;min-width:0;flex:0 1 auto}',
    '.ob-chemin li:not(:last-child){flex-shrink:3}',
    '.ob-chemin li+li::before{content:"";flex:none;width:16px;height:16px;background:var(--faint,#63717d);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2.2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'m9 18 6-6-6-6\'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2.2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'m9 18 6-6-6-6\'/%3E%3C/svg%3E") center/contain no-repeat}',
    '.ob-maillon{display:block;box-sizing:border-box;min-width:3em;max-width:220px;height:44px;margin:0;padding:0 8px;border:0;border-radius:10px;background:none;font:inherit;line-height:44px;color:var(--muted,#4e5d69);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;-webkit-tap-highlight-color:transparent;transition:background-color .15s,color .15s}',
    'button.ob-maillon{cursor:pointer}',
    '.ob-ici{max-width:340px;color:var(--ink,#202930);font-weight:600}',
    '@media (hover:hover){.ob-retour:hover,.ob-olda:hover,.ob-marque .ob-app:hover,button.ob-maillon:hover{background:var(--hover,rgba(74,98,116,.07));color:var(--ink,#202930)}}',
    // Téléphone : Retour, le menu des apps, puis l'endroit où l'on est (le chemin entier reste dans Retour, qui le remonte)
    '@media (max-width:699px){.ob-chemin li:not(:last-child){display:none}.ob-chemin li:last-child::before{display:none}.ob-barre[data-ob-profond] .ob-marque .ob-app{display:none}.ob-barre[data-ob-profond] .ob-filet{display:none}.ob-ici{max-width:52vw}}',
    // Le menu
    '.ob-apps{position:fixed;inset:auto;box-sizing:border-box;margin:0;padding:6px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line,#d6dde3);border-radius:16px;background:var(--surface,#fff);color:var(--ink,#202930);box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));font:400 var(--fs-note,14px)/1.3 var(--font,Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif);-webkit-font-smoothing:antialiased;z-index:2147483000;animation:ob-apps-in .16s cubic-bezier(.2,.9,.25,1)}',
    '.ob-apps[hidden]{display:none}',
    '@keyframes ob-apps-in{from{opacity:0;transform:translateY(-4px) scale(.98)}}',
    '@media (prefers-reduced-motion:reduce){.ob-apps{animation:none}.ob-olda-v{transition:none}}',
    '.ob-apps-l{display:grid;gap:2px}',
    '.ob-app-l{display:flex;align-items:center;gap:12px;min-height:48px;padding:6px 12px 6px 6px;border-radius:12px;color:inherit;text-decoration:none;font-size:var(--fs-texte,16px);font-weight:600;-webkit-tap-highlight-color:transparent}',
    '@media (hover:hover){.ob-app-l:hover{background:var(--hover,rgba(74,98,116,.07))}}',
    '.ob-app-l:focus-visible{background:var(--hover,rgba(74,98,116,.07))}',
    '.ob-app-l[aria-current="page"]{background:var(--duck-voile,rgba(74,98,116,.08))}',
    '.ob-app-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ob-app-note{flex:none;font-size:var(--fs-mini,12px);font-weight:600;color:var(--muted,#4e5d69)}',
    '.ob-ico{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:10px;overflow:hidden;background:linear-gradient(135deg,var(--c-hi),var(--c-lo));color:#fff;font-size:var(--fs-note,14px);font-weight:700}',
    '.ob-ico svg{width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.ob-ico img{width:100%;height:100%;object-fit:cover}',
    '.ob-apps-filet{height:1px;margin:4px 8px;background:var(--line-soft,#e4e9ed)}',
    '.ob-apps-att{margin:0;padding:14px 12px;color:var(--muted,#4e5d69)}'
  ].join('\n');
  (doc.head || racine).appendChild(style);

  window.oldaFil = {
    poser: function (maillons) {
      fil = (Array.isArray(maillons) ? maillons : []).filter(Boolean).map(function (m) {
        return { nom: String(m.nom != null ? m.nom : m.label != null ? m.label : ''), aller: typeof m.aller === 'function' ? m.aller : null, href: m.href || '', titre: m.titre || '' };
      });
      rendreFil();
    },
    accueil: function (fn) { accueilFn = typeof fn === 'function' ? fn : null; },
    retour: function () { cibleRetour().go(); },
    dashboard: versDashboard
  };
  // Le Dashboard autour donne la liste des apps de la personne au poste (son ordre, sans celles qu'elle a retirées).
  addEventListener('message', function (e) {
    if (!cadre || e.source !== window.parent || !OK.test(e.origin) || !e.data || e.data.olda !== 'apps' || !Array.isArray(e.data.apps)) return;
    cible = cible || e.origin;
    appsDash = true;
    apps = e.data.apps.filter(function (a) { return a && typeof a.url === 'string' && /^https?:/.test(a.url); }).map(app_);
    ici = typeof e.data.ici === 'string' ? e.data.ici : null;
    if (menuOuvert()) remplirMenu();
    majRetour();
  });
  // Une appli qui change d'écran sans fil (une ancre, un pas d'historique) : Retour suit.
  addEventListener('hashchange', majRetour); addEventListener('popstate', majRetour);
  // Posée maintenant, ou dès que la barre arrive (le Logo Maker la monte en JS, d'autres la redessinent).
  var prevuNav = false;
  var revoirNav = function () {
    prevuNav = false;
    var b = doc.querySelector('.ob-barre');
    if (b && !b.__obNav) { if (nav) nav.chemin = null; installer(); }
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', revoirNav); else revoirNav();
  new MutationObserver(function () { if (!prevuNav) { prevuNav = true; requestAnimationFrame(revoirNav); } })
    .observe(racine, { childList: true, subtree: true });

  if (cadre) window.parent.postMessage({ olda: 'hub-ready' }, '*');

  // HORS LIGNE (Montagne V2, 12/12/2026) : quand le réseau tombe, une pastille ambre « Hors ligne » dans la barre,
  // la même dans toutes les applis, sans rien leur ajouter. Elle part toute seule au retour du réseau.
  var styleHL = doc.createElement('style');
  styleHL.textContent = '.ob-hors-ligne{flex:none;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 12px;margin-left:auto;border-radius:var(--pilule,999px);'
    + 'background:var(--warn-bg,#fdf3e5);color:var(--warn,#b45309);font:600 var(--fs-mini,12px)/1 var(--font,Inter,system-ui,sans-serif);white-space:nowrap}'
    + '.ob-hors-ligne::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor}'
    + '.ob-hors-ligne+.ob-bout,.ob-hors-ligne+.ob-actions{margin-left:8px}';
  (doc.head || racine).appendChild(styleHL);
  var majReseau = function () {
    var b = doc.querySelector('.ob-barre'); if (!b) return;
    var p = b.querySelector('.ob-hors-ligne');
    if (navigator.onLine !== false) { if (p) p.remove(); return; }
    if (p) return;
    p = doc.createElement('span'); p.className = 'ob-hors-ligne'; p.setAttribute('role', 'status');
    p.textContent = 'Hors ligne'; p.title = 'Pas de réseau : un enregistrement peut échouer tant qu’il ne revient pas.';
    var bout = b.querySelector('.ob-bout, .ob-actions');
    if (bout) b.insertBefore(p, bout); else b.appendChild(p);
  };
  addEventListener('online', majReseau); addEventListener('offline', majReseau);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', majReseau); else majReseau();

  // LES CONSIGNES (06/12/2026) : le compteur « à faire » de la barre et la voix de la journée (consignes.js),
  // posés dans chaque appli avec la barre, sans rien ajouter aux applis.
  if (!window.oldaConsignes && !doc.querySelector('script[src*="consignes.js"]')) {
    var sc = doc.createElement('script');
    sc.src = ICI_SCRIPT.replace(/barre\.js(\?.*)?$/, 'consignes.js'); sc.defer = true;
    (doc.head || racine).appendChild(sc);
  }
})();
