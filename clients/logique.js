/* BASE CLIENTS & PROJETS — LA LOGIQUE, SANS LA PAGE (17/12/2026).
   Charlie : « une base de données qu'on prend plaisir à utiliser, simple et efficace : si on a besoin de voir le BAT d'un
   client, ça doit être ultra rapide ». Ce que base.js décide sans toucher à l'écran : qui répond à la recherche, dans quel
   ordre, le projet d'à côté (flèches), et ce que le poste garde pour s'ouvrir tout de suite. Testé : tests/base-clients.test.mjs.
   window.oldaBaseLogique = { plat, mots, projets, clientsVisibles, ordreProjets, voisin, lireCache, garderCache,
                              lireDossiers, garderDossiers, apercu } */
(() => {
  // Accents, casse : « Café » = « cafe ».
  const plat = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mots = (q) => plat(q).split(/\s+/).filter(Boolean);

  // LES PROJETS QUI RÉPONDENT. Chaque mot tapé doit se trouver dans le projet ou dans son client (« acme polo 2026 »).
  // LA RECHERCHE CHERCHE PARTOUT (17/12/2026) : Pro, One Shot et À classer — on trouve un client sans savoir dans quelle
  // liste il est. Sans recherche, ou quand on a restreint la recherche à une liste (`limite`), seulement la liste choisie.
  //   elements : [{ c, secteur, mots_ }]   parId : Map id → { cat, mots_ }
  //   f : { q, cat, limite, client, secteur }   sans : { cat, client, secteur } = les filtres à ignorer (pour compter)
  function projets(elements, parId, f, sans = {}) {
    const m = mots(f.q), parListe = !m.length || !!f.limite;
    return elements.filter((e) => {
      const c = parId.get(e.c);
      if (!c) return false;
      if (!sans.cat && parListe && (c.cat || '') !== (f.cat || '')) return false;
      if (!sans.client && f.client && e.c !== f.client) return false;
      if (!sans.secteur && f.secteur && e.secteur !== f.secteur) return false;
      return m.every((x) => e.mots_.includes(x) || c.mots_.includes(x));
    });
  }

  // Les clients d'une liste (pro | oneshot | '' = à classer) qui répondent : un de leurs projets répond, ou leur nom
  // (tant qu'aucun secteur n'est imposé : un client sans projet DTF n'a rien à faire sous « DTF »).
  function clientsVisibles(cat, clients, elements, parId, f) {
    const m = mots(f.q);
    const avec = new Set(projets(elements, parId, f, { client: true, cat: true }).map((e) => e.c));
    return clients.filter((c) => (c.cat || '') === (cat || '')
      && (avec.has(c.id) || (!f.secteur && (!m.length || m.every((x) => c.mots_.includes(x))))));
  }

  // L'ORDRE DU CENTRE, celui des flèches : un client choisi → ses projets, le plus récent d'abord ; sinon groupés par
  // client (dans l'ordre de la colonne de gauche, `ordreClients(idA, idB)`), le plus récent d'abord dans chacun.
  const recent = (a, b) => String(b.maj || '').localeCompare(String(a.maj || ''));
  function ordreProjets(liste, { client = '', ordreClients = () => 0 } = {}) {
    const tries = liste.slice().sort(recent);
    if (client) return tries;
    const groupes = new Map();
    for (const e of tries) { if (!groupes.has(e.c)) groupes.set(e.c, []); groupes.get(e.c).push(e); }
    return [...groupes.keys()].sort(ordreClients).flatMap((id) => groupes.get(id));
  }

  // Le projet d'à côté (↓ = sens 1, ↑ = sens -1) ; rien de choisi : le premier (ou le dernier en remontant). Butée aux bouts.
  function voisin(cles, actuelle, sens) {
    if (!cles.length) return null;
    const i = cles.indexOf(actuelle);
    if (i < 0) return sens < 0 ? cles[cles.length - 1] : cles[0];
    return cles[Math.min(cles.length - 1, Math.max(0, i + sens))];
  }

  // CE QUE LE POSTE GARDE (localStorage), pour s'ouvrir sans attendre le réseau : l'index de la base (clients et projets,
  // ~60 Ko, sans l'annuaire de l'île) et, par projet BAT Studio, l'adresse de son BAT (son « dossier »). L'écran se dessine
  // avec, puis la base dit si quelque chose a changé (GET /index?v=) : on ne relit que dans ce cas.
  const CACHE = 'bc_index_v2', DOSSIERS = 'bc_dossiers_v1', MAX_DOSSIERS = 400;
  function lireCache(stock) {
    try {
      const d = JSON.parse(stock.getItem(CACHE) || 'null');
      return d && typeof d.version === 'string' && d.version && Array.isArray(d.clients) && Array.isArray(d.elements) ? d : null;
    } catch (_) { return null; }
  }
  function garderCache(stock, d) {
    try { stock.setItem(CACHE, JSON.stringify({ version: d.version, clients: d.clients, elements: d.elements })); return true; } catch (_) { return false; }
  }
  // Les dossiers : { ref: { d, le } }. Seuls ceux qui servent (lus, pas en cours ni en erreur) ; les 400 plus récents.
  function lireDossiers(stock) {
    try {
      const o = JSON.parse(stock.getItem(DOSSIERS) || '{}');
      const m = new Map();
      for (const [ref, v] of Object.entries(o && typeof o === 'object' ? o : {})) if (v && v.d && typeof v.d === 'object') m.set(ref, v);
      return m;
    } catch (_) { return new Map(); }
  }
  function garderDossiers(stock, m) {
    const bons = [...m.entries()].filter(([, v]) => v?.d && !v.d.charge && !v.d.erreur).sort((a, b) => (b[1].le || 0) - (a[1].le || 0)).slice(0, MAX_DOSSIERS);
    try { stock.setItem(DOSSIERS, JSON.stringify(Object.fromEntries(bons))); return true; } catch (_) { return false; }
  }

  // Le PDF dans le lecteur de Chrome : petit, la première page entière, sans barre d'outils ; en grand, avec (zoom,
  // impression, téléchargement), la page entière aussi.
  const apercu = (url, grand = false) => url.split('#')[0] + (grand ? '#view=Fit' : '#toolbar=0&navpanes=0&view=Fit');

  window.oldaBaseLogique = { plat, mots, projets, clientsVisibles, ordreProjets, voisin, lireCache, garderCache, lireDossiers, garderDossiers, apercu };
})();
