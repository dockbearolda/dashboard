/* LA RECHERCHE COMMUNE (07/12/2026, Charlie : « une recherche intelligente, partagée et connectée entre toutes les
   applications : au focus, les derniers clients et les projets récents en un clic ; chercher par client, société,
   référence produit, numéro de projet, de devis ou de BAT, ou un mot-clé ; un client choisi dans un formulaire le
   pré-remplit et y lie le projet ; résultats groupés Clients, Projets / BAT, Devis, pareil dans toutes les apps »).

   LA SOURCE : la base commune (olda-base), relayée par BAT Studio (/api/recherche/…, son worker/recherche.js), donc par
   le relais /olda-bat/ de chaque appli (même adresse que la page : le cookie Access suit). Les apps y poussent ce
   qu'elles enregistrent ; BAT Studio y envoie ses BAT textile et Trotec dès qu'on lit l'index.
   On lit TOUT une fois (l'index compact, versionné : relu à chaque ouverture, seulement s'il a changé) et on cherche ici :
   chaque frappe répond tout de suite, sans réseau. Le moteur est celui de BAT Studio (src/js/recherche.js) :
   « ns 300 », « n300 », « NS-300 » et une faute de frappe passent, et ce qui a été tapé juste passe devant.

   Chargé par chaque appli : <script src="https://olda-dashboard.dockbear.workers.dev/recherche.js" defer></script>
   (data-sans-raccourci : pas de ⌘K, le Dashboard a le sien)
   window.oldaTrouver :
     ouvrir(q?)                          la fenêtre de recherche — aussi ⌘K / Ctrl K, sauf quand le Dashboard autour la prend
     barre(hote, { appli })              le champ « Rechercher » et son panneau, posés dans hote (le Dashboard) → le champ
                                         appli() : l'appli ouverte qui prend la frappe ({ chercher(q), touche(key) }) ou rien
     lier(champ, { remplir, choisi, enLigne })  un champ « Client » de formulaire : derniers clients au focus, suggestions en tapant ;
                                         au choix, remplir = { email: <input>, telephone: <input>, adresse, siret, societe, code }
                                         se remplissent (s'ils sont vides), choisi(fiche) est appelé, champ.dataset.clientId est posé.
                                         En tapant, les entreprises de Saint-Martin et de Saint-Barth pas encore clientes (l'annuaire de la base,
                                         08/12/2026) viennent sous les clients, chacune avec son île (SXM / St Barth) : en choisir une remplit
                                         ses contacts ; elle devient cliente à l'enregistrement. La recherche (barre, ⌘K) les montre aussi.
     indexer(element)        → Promise<{ clientId }>   une app pousse ce qu'elle vient d'enregistrer (affiché ici tout de suite)
                                         { source, ref, type, client | clientId, contact?, titre?, numero?, reference?, etat?, url?, mots? }
     contact({ client | clientId, telephone }) → Promise<{ clientId }>  le numéro dans la fiche (messages.js, à l'enregistrement)
     telephoneDe(nom, clientId?) → Promise<'0690123456' | ''>  le numéro déjà connu de ce client (pré-remplir)
     fiche(id)               → Promise<fiche entière>  ·  chercher(q) → { clients, entreprises, projets, devis }  ·  recents()  ·  precharger()
     configurer({ source, ouvrir(el) })  l'appli rouvre elle-même ses éléments, sur place (ouvrir rend true) — sinon un onglet
   Les couleurs, arrondis, tailles : les jetons d'olda.css (charte Montagne). */
(() => {
  if (window.oldaTrouver) return;
  const script = document.currentScript;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const myolda = /\.myolda\.com$/.test(location.hostname);
  // Comme fiches.js et bulle.js : sur myolda.com, l'appli relaie /olda-bat/… à BAT Studio.
  const API = (script && script.dataset.bat) || (local && new URLSearchParams(location.search).get('bat'))
    || (location.hostname === 'bat.myolda.com' || local ? location.origin
      : myolda ? location.origin + '/olda-bat' : 'https://bat.myolda.com');

  // ================================================================ LES DONNÉES
  const CLE = 'olda_recherche';
  let donnees = null, lu = 0, enCours = null, prep = null, muet = false;
  const abonnes = new Set();
  const annoncer = () => { prep = null; for (const f of abonnes) { try { f(); } catch (_) { /* un abonné cassé n'arrête pas les autres */ } } };
  try { const c = JSON.parse(sessionStorage.getItem(CLE) || 'null'); if (Array.isArray(c?.clients) && Array.isArray(c?.elements)) donnees = c; } catch (_) { /* rien en cache */ }
  const garder = () => { try { sessionStorage.setItem(CLE, JSON.stringify(donnees)); } catch (_) { /* plein ou privé : tant pis */ } };

  // Relue à chaque ouverture, 5 s au plus entre deux ; avec la version connue, la base ne renvoie que « inchangé ».
  function charger(force) {
    if (enCours) return enCours;
    if (!force && Date.now() - lu < 5000) return Promise.resolve();
    const v = donnees?.version && !donnees.local ? '?v=' + encodeURIComponent(donnees.version) : '';
    enCours = fetch(API + '/api/recherche/index' + v, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        muet = !j;
        if (!j) { if (!donnees) annoncer(); return; }
        lu = Date.now();
        if (j.inchange) return;
        if (Array.isArray(j.clients) && Array.isArray(j.elements)) {
          donnees = { version: j.version, clients: j.clients, elements: j.elements, annuaire: Array.isArray(j.annuaire) ? j.annuaire : [] };
          garder(); annoncer();
        }
      })
      .catch(() => { muet = true; if (!donnees) annoncer(); })   // base muette : on garde ce qu'on a
      .finally(() => { enCours = null; });
    return enCours;
  }

  // Ce qu'on cherche, préparé une fois par version : le nom du client sur chaque élément, les éléments de chaque client.
  function prepare() {
    if (prep) return prep;
    const clients = new Map(), parClient = new Map();
    for (const c of donnees?.clients || []) clients.set(c.id, { ...c, n: 0, dernier: '' });
    const elements = (donnees?.elements || []).map((e) => {
      const c = clients.get(e.c);
      if (c) { c.n++; if ((e.maj || '') > c.dernier) c.dernier = e.maj || ''; }
      const x = { ...e, client: c?.nom || '' };
      if (!parClient.has(e.c)) parClient.set(e.c, []);
      parClient.get(e.c).push(x);
      return x;
    });
    for (const l of parClient.values()) l.sort(recent);
    return (prep = { clients: [...clients.values()], parId: clients, elements, parClient });
  }
  const recent = (a, b) => String(b.maj || '').localeCompare(String(a.maj || ''));

  const fiches = new Map();
  async function fiche(id) {
    const f = fiches.get(id);
    if (f && Date.now() - f.le < 30000) return f.fiche;
    const r = await fetch(API + '/api/recherche/clients/' + encodeURIComponent(id), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'La fiche du client ne répond pas.');
    fiches.set(id, { le: Date.now(), fiche: j });
    return j;
  }

  // Une app pousse ce qu'elle vient d'enregistrer. À l'écran TOUT DE SUITE (le client aussi, s'il est nouveau), puis la base.
  async function indexer(el) {
    if (!el || !el.source || !el.ref || !el.type) throw new Error('Élément incomplet.');
    if (donnees) {
      const k = cle(el.client);
      let c = el.clientId ? donnees.clients.find((x) => x.id === el.clientId) : donnees.clients.find((x) => cle(x.nom) === k);
      if (!c && k) { c = { id: 'local:' + k, nom: String(el.client).trim(), cree: new Date().toISOString(), maj: new Date().toISOString() }; donnees.clients.push(c); }
      if (c) {
        donnees.elements = donnees.elements.filter((e) => !(e.source === el.source && e.ref === String(el.ref)));
        donnees.elements.push({ c: c.id, source: el.source, ref: String(el.ref), type: el.type, titre: el.titre, numero: el.numero,
          reference: el.reference, etat: el.etat, url: el.url, mots: el.mots, maj: new Date().toISOString() });
        donnees.local = true;   // à relire en entier dès que la base aura répondu
        annoncer();
      }
    }
    const r = await fetch(API + '/api/recherche/elements', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(el) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'La recherche commune ne répond pas.');
    if (j.clientId) fiches.delete(j.clientId);
    charger(true);
    return j;
  }

  // Le téléphone donné à l'enregistrement (07/12/2026) : dans la fiche du client, qui le garde au format 0690123456.
  async function contact(c) {
    const r = await fetch(API + '/api/recherche/contacts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'La base client ne répond pas.');
    if (j.clientId) fiches.delete(j.clientId);
    if (donnees && j.telephone) {
      const x = (j.clientId && donnees.clients.find((y) => y.id === j.clientId)) || donnees.clients.find((y) => cle(y.nom) === cle(c.client));
      if (x) { x.tel = j.telephone; garder(); }
    }
    charger(true);
    return j;
  }
  async function telephoneDe(nom, clientId) {
    await charger();
    const k = cle(nom);
    const c = (clientId && donnees?.clients.find((x) => x.id === clientId)) || (k && donnees?.clients.find((x) => cle(x.nom) === k));
    return c?.tel || '';
  }

  // ================================================================ LE MOTEUR (celui de BAT Studio, src/js/recherche.js)
  const sansAccents = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const squelette = (v) => sansAccents(v).replace(/[^a-z0-9]/g, '');
  const cle = (v) => sansAccents(v).replace(/[^a-z0-9]+/g, ' ').trim();
  const motsDe = (requete) => sansAccents(requete).split(/\s+/).map(squelette).filter(Boolean);
  const cacheIndexe = new Map(), cacheNorme = new Map();
  function squeletteIndexe(texte) {
    const src = String(texte ?? '');
    let r = cacheIndexe.get(src);
    if (r) return r;
    let s = '', i = 0;
    const pos = [];
    for (const ch of src) { for (const c of squelette(ch)) { s += c; pos.push(i); } i += ch.length; }
    if (cacheIndexe.size > 6000) cacheIndexe.clear();
    cacheIndexe.set(src, r = { s, pos });
    return r;
  }
  function norme(texte) {
    const src = String(texte ?? '');
    let r = cacheNorme.get(src);
    if (!r) {
      if (cacheNorme.size > 6000) cacheNorme.clear();
      cacheNorme.set(src, r = { s: squelette(src), mots: sansAccents(src).split(/[^a-z0-9]+/).filter(Boolean) });
    }
    return r;
  }
  const debutDeMot = (pos, k) => k === 0 || pos[k] !== pos[k - 1] + 1;
  // La lettre oubliée d'une référence (« n300 » dans « ns300 ») : jamais pour un nom, il ramènerait tout.
  function sousSequence(chaine, q) {
    let i = 0, trous = 0, debut = -1;
    for (const c of q) {
      const k = chaine.indexOf(c, i);
      if (k < 0) return null;
      if (debut < 0) debut = k;
      if (i > 0) trous += k - i;
      i = k + 1;
    }
    return { trous, debut };
  }
  // Une faute de frappe pardonnée, une seule : lettre changée, oubliée, ajoutée, ou deux voisines inversées.
  function aUneFautePres(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0;
    while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  // Quatre lettres au moins, des lettres seulement, la première juste : sinon ce n'est plus une faute, c'est un autre mot.
  function fauteEn(s, pos, q) {
    if (q.length < 4 || !/^[a-z]+$/.test(q)) return false;
    for (let k = 0; k < s.length; k++) {
      if (s[k] !== q[0] || !debutDeMot(pos, k)) continue;
      for (const L of [q.length, q.length - 1, q.length + 1]) if (k + L <= s.length && aUneFautePres(q, s.slice(k, k + L))) return true;
    }
    return false;
  }
  function scoreRef(ref, q) {
    const s = norme(ref).s;
    if (!s || !q) return 0;
    if (s === q) return 1000;
    if (s.startsWith(q)) return 900 - Math.min(99, s.length - q.length);
    if (s.includes(q)) return 700 - Math.min(99, s.length - q.length);
    const sub = q.length >= 3 && sousSequence(s, q);
    return sub ? 500 - Math.min(199, sub.trous * 10 + sub.debut) : 0;
  }
  function scoreTexte(texte, q) {
    const { s, mots } = norme(texte);
    if (!s || !q) return 0;
    if (s === q) return 450;
    if (s.startsWith(q)) return 400;
    if (mots.some((m) => m.startsWith(q))) return 300;
    if (s.includes(q)) return 250;
    const { s: si, pos } = squeletteIndexe(texte);
    return fauteEn(si, pos, q) ? 150 : 0;
  }
  function scoreChamp(c, q) {
    if (c.v == null || c.v === '') return 0;
    if (c.mode === 'ref') return scoreRef(c.v, q);
    if (c.mode === 'exact') return norme(c.v).s === q ? 600 : 0;
    return scoreTexte(c.v, q);
  }
  function scoreMot(champs, q) {
    let best = 0;
    for (const c of champs) { const s = scoreChamp(c, q); if (s > 0) best = Math.max(best, s + (c.bonus || 0)); }
    return best;
  }
  // La requête entière (« ns 300 » → « ns300 »), ou mot à mot (chaque mot doit trouver preneur) : la meilleure lecture.
  function scoreChamps(champs, requete) {
    const brut = squelette(requete);
    if (!brut) return 0;
    const entier = scoreMot(champs, brut), mots = motsDe(requete);
    let somme = 0;
    if (mots.length > 1) {
      for (const m of mots) { const s = scoreMot(champs, m); if (!s) { somme = 0; break; } somme += s; }
      somme = Math.round(somme / mots.length);
    }
    return Math.max(entier, somme);
  }

  // ================================================================ CE QU'ON CHERCHE
  const APPS = { bat: 'BAT Studio', laser: 'Gabarit OLDA', tasses: 'Tasses'   /* Trotec Maker renvoie vers Gabarit OLDA (12/12/2026) */, devis: 'Devis textile', planning: 'Planning', 'tarif-laser': 'Tarif Laser', planche: 'Gabarit OLDA', chiffrage: 'Chiffrage', pressage: 'Pressage' };
  const TYPES = { projet: 'Projet', bat: 'BAT', devis: 'Devis', opportunite: 'Opportunité', commande: 'Commande', chiffrage: 'Chiffrage', fiche: 'Fiche', gabarit: 'Gabarit' };
  const ETATS = { valide: ['Validé', 'ok'], termine: ['Terminé', 'ok'], attente: ['Attente du client', 'attente'], modif: ['À modifier', 'danger'], refuse: ['Refusé', 'danger'], brouillon: ['Brouillon', ''] };
  const champsClient = (c) => [{ v: c.nom, bonus: 30 }, { v: c.societe, bonus: 20 }, { v: c.code, mode: 'exact', bonus: 25 }];
  const champsAnnuaire = (a) => [{ v: a.nom, bonus: 30 }];
  // Dans la recherche (barre, ⌘K) : le nom d'abord, puis le métier et le quartier (« plombier », « gustavia »).
  const champsEntreprise = (a) => [{ v: a.nom, bonus: 30 }, { v: a.type }, { v: a.act }, { v: a.q }];
  // L'ÎLE DE CHAQUE ENTREPRISE (08/12/2026, Charlie : « quand je tape le début d'une lettre, ça doit m'indiquer si c'est des
  // boîtes de SXM ou de St Barth »). Sans île dans l'index : Saint-Martin.
  const ILES = { sxm: ['SXM', 'Saint-Martin'], sbh: ['St Barth', 'Saint-Barthélemy'] };
  const ileDe = (a) => ILES[a.ile === 'sbh' ? 'sbh' : 'sxm'];
  const pastilleIle = (a) => `<span class="otr-pil" data-ile="${a.ile === 'sbh' ? 'sbh' : 'sxm'}">${ileDe(a)[0]}</span>`;
  const champsElement = (e) => [
    { v: e.numero, mode: 'ref', bonus: 40 }, { v: e.titre, bonus: 20 }, { v: e.client, bonus: 10 }, { v: e.reference, mode: 'ref', bonus: 15 },
    { v: e.mots }, { v: e.ref, mode: 'exact' }, { v: TYPES[e.type] }, { v: APPS[e.source] },
  ];
  const classer = (liste, champs, q) => liste.map((x) => [scoreChamps(champs(x), q), x]).filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0] || recent(a[1], b[1])).map(([, x]) => x);

  function chercher(q, max = { clients: 5, entreprises: 5, projets: 8, devis: 5 }) {
    const d = prepare();
    if (!squelette(q)) return { clients: [], entreprises: [], projets: [], devis: [] };
    const elements = classer(d.elements, champsElement, q);
    const clients = classer(d.clients, champsClient, q);
    const noms = new Set(clients.map((c) => cle(c.nom)));
    return {
      clients: clients.slice(0, max.clients),
      entreprises: classer(donnees?.annuaire || [], champsEntreprise, q).filter((a) => !noms.has(cle(a.nom))).slice(0, max.entreprises ?? 5),
      projets: elements.filter((e) => e.type !== 'devis').slice(0, max.projets),
      devis: elements.filter((e) => e.type === 'devis').slice(0, max.devis),
    };
  }
  function recents(max = { clients: 5, projets: 6 }) {
    const d = prepare();
    return {
      clients: [...d.clients].sort((a, b) => String(b.cree || '').localeCompare(String(a.cree || ''))).slice(0, max.clients),
      projets: [...d.elements].sort(recent).slice(0, max.projets),
    };
  }

  // ================================================================ LE DESSIN
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Surligne les mots tapés, accents et casse ignorés (un caractère de l'original = un caractère plié).
  function surligner(texte, q) {
    const src = String(texte ?? '');
    const mots = sansAccents(q).split(/[^a-z0-9]+/).filter((m) => m.length >= 2);
    if (!mots.length) return esc(src);
    const plie = [...src].map((ch) => sansAccents(ch)[0] || ch).join('');
    const on = new Array([...src].length).fill(false);
    for (const m of mots) { let i = plie.indexOf(m); while (i >= 0) { for (let k = i; k < i + m.length; k++) on[k] = true; i = plie.indexOf(m, i + m.length); } }
    let out = '', ouvert = false;
    [...src].forEach((ch, k) => { if (on[k] !== ouvert) { out += on[k] ? '<mark>' : '</mark>'; ouvert = on[k]; } out += esc(ch); });
    return out + (ouvert ? '</mark>' : '');
  }
  function quand(iso) {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const s = (Date.now() - t) / 1000;
    if (s < 3600) return s < 60 ? 'à l’instant' : `il y a ${Math.floor(s / 60)} min`;
    const auj = new Date(); auj.setHours(0, 0, 0, 0);
    if (t >= auj.getTime()) return 'aujourd’hui';
    if (t >= auj.getTime() - 864e5) return 'hier';
    return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  const I = {
    client: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bat: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 14 2 2 4-4"/>',
    devis: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    projet: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    opportunite: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4"/>',
    commande: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    loupe: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    retour: '<path d="m15 18-6-6 6-6"/>',
    suite: '<path d="m9 18 6-6-6-6"/>',
    // La recherche de l'appli (15/12/2026) : un vêtement du stock, un rayon, un mot-clé, une carte du Planning.
    textile: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
    rayon: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    etiquette: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
    carte: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7M12 7v4M16 7v9"/>',
  };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const icone = (type) => svg(I[type] || (type === 'chiffrage' || type === 'fiche' ? I.devis : I.projet));
  const sur = (u) => (/^https?:\/\//.test(String(u || '')) ? u : '');

  function ligneClient(c, q, k) {
    const meta = [c.societe, c.code, c.n ? `${c.n} projet${c.n > 1 ? 's' : ''}` : 'aucun projet', c.dernier ? 'dernier ' + quand(c.dernier) : ''].filter(Boolean).join(' · ');
    // UN CLIENT OLDA SE VOIT D'UN COUP D'ŒIL (15/12/2026, Charlie : « les clients OLDA doivent avoir un cadre d'une
    // couleur particulière pour les retrouver directement ») : cadré d'ardoise, toujours au-dessus des entreprises de l'île.
    return `<button type="button" class="otr-l otr-l-olda" data-k="${k}" role="option" aria-selected="false">
      <span class="otr-ic otr-ic-client">${svg(I.client)}</span>
      <span class="otr-t"><b>${surligner(c.nom, q)}</b><small>${esc(meta)}</small></span>
      <span class="otr-suite">${svg(I.suite)}</span></button>`;
  }
  function ligneElement(e, q, k, { sansClient = false } = {}) {
    const etat = ETATS[e.etat];
    const quoi = [TYPES[e.type], e.numero ? 'n° ' + e.numero : ''].filter(Boolean).join(' ');
    const meta = [sansClient ? '' : e.client, quoi, e.reference ? 'réf. ' + e.reference : '', APPS[e.source] || e.source, quand(e.maj)].filter(Boolean).join(' · ');
    const titre = e.titre || TYPES[e.type] || 'Sans titre';
    const corps = `<span class="otr-ic">${icone(e.type)}</span>
      <span class="otr-t"><b>${surligner(titre, q)}</b><small>${surligner(meta, q)}</small></span>
      ${etat ? `<span class="otr-pil" data-ton="${etat[1]}">${etat[0]}</span>` : ''}`;
    const u = sur(e.url);
    return u ? `<a class="otr-l" data-k="${k}" role="option" aria-selected="false" href="${esc(u)}" target="_blank" rel="noopener">${corps}</a>`
      : `<button type="button" class="otr-l" data-k="${k}" role="option" aria-selected="false">${corps}</button>`;
  }
  // Une entreprise de l'annuaire (pas encore cliente) : son métier, son quartier, son numéro.
  function ligneAnnuaire(a, q, k) {
    const meta = [a.act, a.q, a.tel].filter(Boolean).join(' · ');
    return `<button type="button" class="otr-l" data-k="${k}" role="option" aria-selected="false">
      <span class="otr-ic">${svg(I.client)}</span>
      <span class="otr-t"><b>${surligner(a.nom, q)}</b><small>${esc(meta || ileDe(a)[1])}</small></span>
      ${pastilleIle(a)}<span class="otr-suite">${svg(I.suite)}</span></button>`;
  }
  const attente = () => (muet ? 'La recherche commune ne répond pas pour l’instant : réessayez dans un moment.' : 'Chargement…');
  const groupe = (titre) => `<div class="otr-g" role="presentation">${esc(titre)}</div>`;

  // Rend { html, items } : items = ce que ↑ ↓ Entrée parcourent, dans l'ordre de l'écran.
  function vue(etat, { compact = false } = {}) {
    const items = [], parts = [];
    const pousser = (sorte, x, html) => { items.push({ sorte, x }); parts.push(html(items.length - 1)); };
    if (etat.client) {
      const c = etat.client, d = prepare();
      const siens = d.parClient.get(c.id) || [];
      pousser('retour', null, (k) => `<button type="button" class="otr-l otr-retour" data-k="${k}" role="option" aria-selected="false"><span class="otr-ic">${svg(I.retour)}</span><span class="otr-t"><b>Tous les résultats</b></span></button>`);
      const f = etat.fiche;
      // Le téléphone ouvre la discussion WhatsApp (oldaTelephone, messages.js) quand le numéro s'y prête.
      const wa = f?.telephone && window.oldaTelephone?.whatsapp(f.telephone);
      const tel = f?.telephone ? (wa ? `<a href="${esc(wa)}" target="_blank" rel="noopener" title="Ouvrir la discussion WhatsApp">${esc(f.telephone)} · WhatsApp</a>` : esc(f.telephone)) : '';
      const contact = f ? [tel, ...[f.email, f.adresse].filter(Boolean).map(esc)].filter(Boolean).join(' · ') : '';
      // LA FICHE RICHE (fiches.js, chargé par le Dashboard, BAT Studio et Trotec Maker) : ses BAT textile et Trotec avec
      // leurs liens à copier, la demande du client, « Refaire le BAT ». Ici seulement si c'est bien le même client.
      const riche = typeof window.oldaFiches?.chercher === 'function' && window.oldaFiches.chercher(c.nom)[0]?.cle === cle(c.nom);
      // Le nom une seule fois : celui de la fiche riche quand elle est là. Le contact (la base commune) toujours.
      const ident = esc([c.societe, c.code].filter(Boolean).join(' · '));
      parts.push(`<div class="otr-fiche">${riche ? '' : `<h3>${esc(c.nom)}</h3>`}${ident ? `<p>${ident}</p>` : ''}${contact ? `<p>${contact}</p>` : ''}</div>`);
      if (riche) parts.push('<div class="otr-riche" data-riche></div>');
      const autres = riche ? siens.filter((e) => e.source !== 'bat' && e.source !== 'laser') : siens;
      const p = autres.filter((e) => e.type !== 'devis'), dv = autres.filter((e) => e.type === 'devis');
      if (p.length) { parts.push(groupe(riche ? 'Ailleurs' : 'Projets / BAT')); for (const e of p) pousser('element', e, (k) => ligneElement(e, '', k, { sansClient: true })); }
      if (dv.length) { parts.push(groupe('Devis')); for (const e of dv) pousser('element', e, (k) => ligneElement(e, '', k, { sansClient: true })); }
      if (!siens.length) parts.push('<p class="otr-vide">Aucun projet pour ce client.</p>');
      return { html: parts.join(''), items, riche };
    }
    if (etat.entreprise) {
      // Une entreprise de l'annuaire (pas encore cliente) : son île, son métier, ses contacts, sa fiche Google.
      const a = etat.entreprise;
      pousser('retour', null, (k) => `<button type="button" class="otr-l otr-retour" data-k="${k}" role="option" aria-selected="false"><span class="otr-ic">${svg(I.retour)}</span><span class="otr-t"><b>Tous les résultats</b></span></button>`);
      const wa = a.tel && window.oldaTelephone?.whatsapp(a.tel);
      const tel = a.tel ? (wa ? `<a href="${esc(wa)}" target="_blank" rel="noopener" title="Ouvrir la discussion WhatsApp">${esc(a.tel)} · WhatsApp</a>` : esc(a.tel)) : '';
      const mail = a.mail ? `<a href="mailto:${esc(a.mail)}">${esc(a.mail)}</a>` : '';
      const google = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([a.nom, a.q, ileDe(a)[1]].filter(Boolean).join(' '));
      parts.push(`<div class="otr-fiche"><h3>${esc(a.nom)} ${pastilleIle(a)}</h3>
        <p>${esc([a.act, a.type, a.q, ileDe(a)[1]].filter(Boolean).join(' · '))}</p>
        ${tel || mail ? `<p>${[tel, mail].filter(Boolean).join(' · ')}</p>` : ''}${a.adr ? `<p>${esc(a.adr)}</p>` : ''}
        <p>Pas encore cliente : elle le devient dès qu’un projet est enregistré à son nom. <a href="${esc(google)}" target="_blank" rel="noopener">Fiche Google</a></p></div>`);
      return { html: parts.join(''), items };
    }
    const q = etat.q || '';
    if (!squelette(q)) {
      const r = recents(compact ? { clients: 3, projets: 4 } : undefined);
      if (r.clients.length) { parts.push(groupe('Clients OLDA · derniers ajoutés')); for (const c of r.clients) pousser('client', c, (k) => ligneClient(c, '', k)); }
      if (r.projets.length) { parts.push(groupe('Projets récents')); for (const e of r.projets) pousser('element', e, (k) => ligneElement(e, '', k)); }
      if (!items.length) parts.push(`<p class="otr-vide">${donnees ? 'Rien encore : les clients et les projets arrivent ici dès qu’ils sont enregistrés.' : attente()}</p>`);
      return { html: parts.join(''), items };
    }
    const r = chercher(q, compact ? { clients: 3, entreprises: 3, projets: 4, devis: 3 } : undefined);
    if (r.clients.length) { parts.push(groupe('Clients OLDA')); for (const c of r.clients) pousser('client', c, (k) => ligneClient(c, q, k)); }
    if (r.entreprises.length) { parts.push(groupe('Entreprises SXM et St Barth')); for (const a of r.entreprises) pousser('entreprise', a, (k) => ligneAnnuaire(a, q, k)); }
    if (r.projets.length) { parts.push(groupe('Projets / BAT')); for (const e of r.projets) pousser('element', e, (k) => ligneElement(e, q, k)); }
    if (r.devis.length) { parts.push(groupe('Devis')); for (const e of r.devis) pousser('element', e, (k) => ligneElement(e, q, k)); }
    if (!items.length) parts.push(`<p class="otr-vide">${donnees ? `Rien pour « ${esc(q.trim())} ».` : attente()}</p>`);
    return { html: parts.join(''), items };
  }

  // ================================================================ OUVRIR CE QU'ON A CHOISI
  const config = { source: null, ouvrir: null };
  function ouvrirElement(e, lien) {
    if (config.ouvrir && e.source === config.source) { try { if (config.ouvrir(e) === true) return true; } catch (_) { /* l'appli n'a pas su : l'onglet */ } }
    const u = sur(e.url);
    if (!u) return false;
    if (window.oldaOuvrir) { window.oldaOuvrir(u); return true; }   // le Dashboard : son onglet
    if (lien) { lien.click(); return true; }                         // un cadre du Dashboard : barre.js l'y ouvre
    window.open(u, '_blank', 'noopener');
    return true;
  }

  // ================================================================ LA LISTE (barre, fenêtre) : un champ, un panneau
  let nUid = 0;
  function liste(champ, panneau, opts = {}) {
    const uid = 'otr' + (++nUid);
    panneau.id = panneau.id || uid + '-l';
    panneau.setAttribute('role', 'listbox');
    champ.setAttribute('role', 'combobox');
    champ.setAttribute('aria-controls', panneau.id);
    champ.setAttribute('aria-autocomplete', 'list');
    let etat = { q: '' }, items = [], at = -1;
    const marquer = () => {
      panneau.querySelectorAll('[data-k]').forEach((n) => n.setAttribute('aria-selected', String(Number(n.dataset.k) === at)));
      const n = panneau.querySelector(`[data-k="${at}"]`);
      if (n) { n.id = `${uid}-${at}`; champ.setAttribute('aria-activedescendant', n.id); n.scrollIntoView({ block: 'nearest' }); }
      else champ.removeAttribute('aria-activedescendant');
    };
    function dessiner() {
      if (etat.client && !prepare().parId.has(etat.client.id)) etat = { q: champ.value };
      const r = vue(etat, { compact: !!opts.compact?.() });
      panneau.innerHTML = r.html;
      if (r.riche) window.oldaFiches.rendre(panneau.querySelector('[data-riche]'), etat.client.nom, { max: 1, fermer: opts.fermer });
      items = r.items;
      at = Math.min(at, items.length - 1);
      if (at < 0 && items.length && !r.riche && (etat.client || etat.entreprise || squelette(etat.q))) at = etat.client ? (items.length > 1 ? 1 : 0) : 0;
      marquer();
      if (r.riche && at < 0) panneau.scrollTop = 0;
    }
    async function choisir(k, lien) {
      const it = items[k];
      if (!it) return;
      if (it.sorte === 'retour') { etat = { q: champ.value }; at = -1; dessiner(); champ.focus(); return; }
      if (it.sorte === 'entreprise') { etat = { q: champ.value, entreprise: it.x }; at = -1; dessiner(); champ.focus(); return; }
      if (it.sorte === 'client') {
        window.oldaFiches?.precharger?.();
        etat = { q: champ.value, client: it.x }; at = -1; dessiner(); champ.focus();
        if (!String(it.x.id).startsWith('local:')) fiche(it.x.id).then((f) => { if (etat.client === it.x) { etat.fiche = f; dessiner(); } }).catch(() => {});
        return;
      }
      if (ouvrirElement(it.x, lien)) opts.fermer?.();
      else { const c = prepare().parId.get(it.x.c); if (c) { etat = { q: champ.value, client: c }; at = -1; dessiner(); } }
    }
    panneau.addEventListener('click', (e) => {
      const n = e.target.closest('[data-k]');
      if (!n) return;
      if (n.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey)) return;   // ⌘ + clic : le navigateur fait son onglet
      const it = items[Number(n.dataset.k)];
      if (n.tagName === 'A' && it?.sorte === 'element' && !(config.ouvrir && it.x.source === config.source) && !window.oldaOuvrir) { opts.fermer?.(); return; }   // le lien fait son travail (barre.js dans un cadre)
      e.preventDefault();
      choisir(Number(n.dataset.k), null);
    });
    panneau.addEventListener('pointermove', (e) => { const n = e.target.closest('[data-k]'); if (n && Number(n.dataset.k) !== at) { at = Number(n.dataset.k); marquer(); } });
    // ↑ ↓ Entrée Échap, et ⌫ dans un champ vide : retour aux résultats.
    function touche(e) {
      if (e.isComposing) return false;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return false;
        at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % items.length; marquer(); return true;
      }
      if (e.key === 'Enter' && at >= 0) { choisir(at, panneau.querySelector(`[data-k="${at}"]`)); return true; }
      if (e.key === 'Backspace' && (etat.client || etat.entreprise) && !champ.value) { etat = { q: '' }; at = -1; dessiner(); return true; }
      if (e.key === 'Escape' && (etat.client || etat.entreprise)) { etat = { q: champ.value }; at = -1; dessiner(); return true; }
      return false;
    }
    const abo = () => { if (panneau.isConnected && !panneau.hidden && (opts.actif ? opts.actif() : true)) dessiner(); };
    abonnes.add(abo);
    return {
      maj() { etat = { q: champ.value }; at = -1; dessiner(); },
      dessiner, touche,
      vider() { etat = { q: '' }; at = -1; },
    };
  }

  // ================================================================ LA BARRE (le Dashboard)
  // Le champ « Rechercher » et son panneau, à la place de celui de fiches.js. Au focus : les derniers clients et les
  // projets récents. Une appli ouverte qui cherche chez elle (opts.appli) garde la frappe, comme avant : le panneau ne
  // couvre pas ses résultats, il ne propose qu'une ligne, « Rechercher … dans toutes les apps » (clic, ou ⌥ Entrée).
  function barre(hote, opts = {}) {
    styler(document);
    hote.classList.add('otr-barre');
    hote.innerHTML = `<label class="otr-champ">${svg(I.loupe)}
      <input type="search" placeholder="Rechercher un client, un projet, un devis" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Rechercher un client, un projet, un devis" aria-expanded="false"></label>
      <div class="otr-panneau" hidden></div>`;
    const champ = hote.querySelector('input'), panneau = hote.querySelector('.otr-panneau');
    let tout = false;   // la frappe va à la recherche commune, même quand l'appli ouverte a la sienne
    const appli = () => (tout ? null : opts.appli ? opts.appli() : null);
    const fermer = () => { panneau.hidden = true; champ.setAttribute('aria-expanded', 'false'); };
    // Le panneau, plus large que le champ, s'ouvre du côté où il a la place (la barre du Dashboard est à droite).
    const montrer = () => {
      panneau.classList.toggle('otr-a-droite', hote.getBoundingClientRect().left + 520 > innerWidth - 12);
      panneau.hidden = false; champ.setAttribute('aria-expanded', 'true');
    };
    const vider = () => { champ.value = ''; tout = false; opts.appli?.()?.chercher(''); fermer(); champ.blur(); };
    const l = liste(champ, panneau, { fermer: vider, actif: () => !panneau.hidden });
    // Ce que le panneau montre : les récents (champ vide), la ligne « dans toutes les apps » (l'appli cherche), ou tout.
    function maj() {
      const q = champ.value.trim();
      if (appli()?.ici) { fermer(); return; }   // l'appli montre sa recherche (ici), sous ce champ
      if (q && appli()) {
        panneau.innerHTML = `<button type="button" class="otr-l otr-tout" data-tout><span class="otr-ic">${svg(I.loupe)}</span>
          <span class="otr-t"><b>Rechercher « ${esc(q)} » dans toutes les apps</b><small>Clients, projets, BAT et devis · ⌥ Entrée</small></span></button>`;
        montrer();
        return;
      }
      l.maj(); montrer();
    }
    const toutesLesApps = () => { const a = opts.appli?.(); tout = true; a?.chercher(''); a?.fermer?.(); maj(); champ.focus(); };
    panneau.addEventListener('click', (e) => { if (e.target.closest('[data-tout]')) { e.preventDefault(); toutesLesApps(); } });
    champ.addEventListener('focus', () => { charger(); const a = appli(); if (a?.ici) a.chercher(champ.value, { ouvert: true }); maj(); });
    champ.addEventListener('input', () => { if (!champ.value.trim()) tout = false; appli()?.chercher(champ.value, { ouvert: true }); maj(); });
    // La recherche de l'appli : le menu se ferme quand le champ perd la main (l'appli garde un clic en cours sur son menu).
    champ.addEventListener('blur', () => setTimeout(() => { const a = appli(); if (a?.ici && document.activeElement !== champ) a.fermer?.(); }, 150));
    // L'appli : « Dans toutes les apps » (sa dernière ligne), ou un élément ouvert (le champ se vide).
    champ.addEventListener('otr-partout', (e) => { champ.value = e.detail || ''; toutesLesApps(); });
    champ.addEventListener('otr-fini', () => { champ.value = ''; tout = false; fermer(); champ.blur(); });
    champ.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const a = appli();
      if (a && e.key === 'Enter' && e.altKey) { e.preventDefault(); toutesLesApps(); return; }
      if (a?.ici) {
        if (/^(ArrowUp|ArrowDown|Enter)$/.test(e.key)) { e.preventDefault(); a.touche(e.key); return; }
        if (e.key === 'Escape') { e.preventDefault(); if (champ.value) { champ.value = ''; a.chercher('', { ouvert: true }); } else { a.fermer?.(); champ.blur(); } return; }
      }
      if (a && champ.value.trim() && /^(ArrowUp|ArrowDown|Enter)$/.test(e.key)) { e.preventDefault(); a.touche(e.key); return; }
      if (!panneau.hidden && !(a && champ.value.trim()) && l.touche(e)) { e.preventDefault(); return; }
      if (e.key === 'Escape') { e.preventDefault(); vider(); }
    });
    document.addEventListener('pointerdown', (e) => {
      if (!hote.contains(e.target) && !e.target.closest?.('dialog, olda-messages, olda-selection')) { fermer(); if (!champ.value.trim()) tout = false; }
    });
    return champ;
  }

  // ================================================================ LA FENÊTRE (⌘K dans chaque appli)
  let fenetre = null;
  function ouvrir(q = '') {
    if (!fenetre) {
      const hote = document.createElement('olda-trouver');
      const sh = hote.attachShadow({ mode: 'open' });
      sh.innerHTML = `<style>${CSS}${CSS_FENETRE}</style><div class="otr-racine" hidden>
        <div class="otr-voile"></div>
        <div class="otr-feuille" role="dialog" aria-modal="true" aria-label="Rechercher dans toutes les apps">
          <label class="otr-champ">${svg(I.loupe)}<input type="search" placeholder="Rechercher un client, un projet, un devis" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Rechercher un client, un projet, un devis" aria-expanded="true"></label>
          <div class="otr-liste"></div>
          <footer class="otr-pied"><span><kbd>↑</kbd> <kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span><kbd>Échap</kbd> fermer</span></footer>
        </div></div>`;
      (document.body || document.documentElement).appendChild(hote);
      const racine = sh.querySelector('.otr-racine'), champ = sh.querySelector('input'), panneau = sh.querySelector('.otr-liste');
      let avant = null;
      const fermer = () => { racine.hidden = true; if (avant?.isConnected) avant.focus?.(); };
      const l = liste(champ, panneau, { fermer, actif: () => !racine.hidden });
      champ.addEventListener('input', () => l.maj());
      champ.addEventListener('keydown', (e) => {
        if (l.touche(e)) { e.preventDefault(); e.stopPropagation(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer(); }
      });
      sh.querySelector('.otr-voile').addEventListener('click', fermer);
      fenetre = { racine, champ, l, fermer, garder: (x) => { avant = x; } };
    }
    fenetre.garder(document.activeElement);
    fenetre.champ.value = q;
    fenetre.racine.hidden = false;
    fenetre.l.maj();
    fenetre.champ.focus();
    charger();
  }
  const fenetreOuverte = () => !!fenetre && !fenetre.racine.hidden;

  // ⌘K / Ctrl K : la fenêtre, partout où le Dashboard autour ne prend pas déjà la recherche (barre.js, html.ob-recherche-prise).
  if (!(script && 'sansRaccourci' in script.dataset)) {
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || (e.key || '').toLowerCase() !== 'k') return;
      if (document.documentElement.classList.contains('ob-recherche-prise')) return;
      e.preventDefault();
      // Une appli qui a sa recherche (ici) : ⌘K va à son champ, s'il est à l'écran.
      if (ici && !ici.champ.hidden && ici.champ.getClientRects().length) { ici.champ.focus(); ici.champ.select(); ici.montrer(); return; }
      if (fenetreOuverte()) fenetre.fermer(); else ouvrir();
    });
  }

  // ================================================================ LA RECHERCHE DE L'APPLI (15/12/2026)
  // Charlie : « tout le monde se plaint de la recherche, c'est un énorme merdier ; la seule que je valide est une recherche
  // intelligente comme dans Fast White, mais par rapport à l'appli : les BAT dans BAT Studio, les cotes dans Cotes DTF… ».
  // Chaque appli dit CE QU'ELLE CHERCHE, et le menu est le même partout, celui de Fast White : au clic, les récents ; à chaque
  // lettre, les meilleurs (le moteur ci-dessus : « ns 300 », une faute, les mots dans n'importe quel ordre, « brazier dos ») ;
  // le premier désigné d'office, ↑ ↓ Entrée, Échap ; en pied, le compte et « Dans toutes les apps » (clients, projets, devis).
  // Seule, l'appli l'ouvre sous son champ ; dans le Dashboard, c'est le champ du haut qui tape (barre.js) et le menu pend sous lui.
  //   oldaTrouver.ici({
  //     champ,           l'<input> de la page (défaut : le premier [data-ob-recherche]) ; aucun : un champ caché est créé,
  //                      le Dashboard s'en sert sur tous les écrans de l'appli
  //     quoi: 'BAT',     ce qu'on cherche, au pluriel : le compte en pied (« 312 BAT ») ; placeholder : « Chercher : … »
  //     elements(),      → [{ id, titre, sous?, ref?, mots?, image?, icone?, etat?: [texte, 'ok'|'attente'|'danger'|''], maj?, priorite? }]
  //                      ref : un code (n° de BAT, NS300) lu comme une référence ; mots : ce qu'on trouve sans le montrer ;
  //                      priorite : un petit plus (10) pour passer devant à égalité (la ligne du t-shirt avant ses logos)
  //     ouvrir(element), Entrée ou un clic
  //     recents?(),      → les éléments du champ vide (défaut : les 8 derniers par maj)
  //     aide?            la ligne du champ vide quand il n'y a pas de récents
  //   }) → { maj() }     maj() : les éléments ont changé, le menu ouvert se redessine
  const MAX_ICI = 30;
  let ici = null;
  const prise = () => document.documentElement.classList.contains('ob-recherche-prise');
  function champsIci(e) { const p = Number(e.priorite) || 0; return [{ v: e.ref, mode: 'ref', bonus: 40 + p }, { v: e.titre, bonus: 20 + p }, { v: e.sous, bonus: 5 }, { v: e.mots }]; }
  function ligneIci(e, q, k) {
    const vign = e.image ? `<span class="otr-ic otr-vign"><img src="${esc(e.image)}" alt="" loading="lazy"></span>`
      : `<span class="otr-ic">${icone(e.icone || 'projet')}</span>`;
    const etat = Array.isArray(e.etat) && e.etat[0] ? `<span class="otr-pil" data-ton="${esc(e.etat[1] || '')}">${esc(e.etat[0])}</span>` : '';
    return `<button type="button" class="otr-l" data-k="${k}" role="option" aria-selected="false">${vign}
      <span class="otr-t"><b>${surligner(e.titre || 'Sans titre', q)}</b>${e.sous ? `<small>${surligner(e.sous, q)}</small>` : ''}</span>${etat}</button>`;
  }
  function ici_(opts) {
    styler(document);
    let champ = opts.champ || document.querySelector('input[data-ob-recherche], [data-ob-recherche] input');
    if (!champ) {
      champ = document.createElement('input');
      champ.type = 'search'; champ.hidden = true;
      champ.setAttribute('data-ob-recherche', '');
      document.body.appendChild(champ);
    }
    const quoi = opts.quoi || 'éléments';
    champ.setAttribute('data-ob-ici', '');
    if (!champ.placeholder || opts.placeholder) champ.placeholder = opts.placeholder || 'Chercher : ' + quoi;
    champ.setAttribute('role', 'combobox');
    champ.setAttribute('aria-autocomplete', 'list');
    champ.setAttribute('aria-expanded', 'false');
    champ.autocomplete = 'off'; champ.spellcheck = false;
    const menu = document.createElement('div');
    menu.className = 'otr-ici';
    menu.id = 'otr' + (++nUid) + '-ici';
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', champ.placeholder);
    champ.setAttribute('aria-controls', menu.id);
    document.body.appendChild(menu);

    let items = [], at = -1, geo = null, tient = false, parent = null, rafD = 0;
    const tous = () => { try { return (opts.elements?.() || []).filter(Boolean); } catch (_) { return []; } };
    const ouvert = () => !menu.hidden;
    // Seule : sous son champ (fixe : une colonne qui défile ne le coupe pas). Dans le Dashboard : sous le champ du haut.
    function placer() {
      const larg = innerWidth;
      let x, y, w;
      if (prise() && geo) { w = Math.max(geo.w, 480); x = geo.x; y = Math.max(8, geo.y + 8); }
      else {
        const r = (champ.closest('[data-ob-recherche]') || champ).getBoundingClientRect();
        w = Math.max(r.width, 420); x = r.left; y = r.bottom + 6;
      }
      w = Math.min(w, larg - 16);
      x = Math.max(8, Math.min(x, larg - w - 8));
      menu.style.left = x + 'px'; menu.style.top = y + 'px'; menu.style.width = w + 'px';
      menu.style.maxHeight = Math.max(200, Math.min(620, innerHeight - y - 12)) + 'px';
    }
    const marquer = () => {
      menu.querySelectorAll('[data-k]').forEach((n) => n.setAttribute('aria-selected', String(Number(n.dataset.k) === at)));
      const n = menu.querySelector(`[data-k="${at}"]`);
      if (n) { n.id = menu.id + '-' + at; champ.setAttribute('aria-activedescendant', n.id); n.scrollIntoView({ block: 'nearest' }); }
      else champ.removeAttribute('aria-activedescendant');
    };
    function dessiner() {
      const q = champ.value.trim(), liste = tous();
      const parts = [];
      if (!squelette(q)) {
        let r;
        try { r = opts.recents ? opts.recents() || [] : [...liste].sort(recent).slice(0, 8); } catch (_) { r = []; }
        items = r.slice(0, MAX_ICI);
        if (items.length) parts.push(groupe('Récents'));
        parts.push(...items.map((e, k) => ligneIci(e, '', k)));
        if (!items.length) parts.push(`<p class="otr-vide">${esc(opts.aide || 'Tapez ce que vous cherchez : un nom, un client, une référence…')}</p>`);
        at = -1;
      } else {
        const r = classer(liste, champsIci, q);
        items = r.slice(0, MAX_ICI);
        parts.push(...items.map((e, k) => ligneIci(e, q, k)));
        if (r.length > MAX_ICI) parts.push(`<p class="otr-plus">Et ${r.length - MAX_ICI} autres : précisez la recherche.</p>`);
        if (!items.length) parts.push(`<p class="otr-vide">Rien pour « ${esc(q)} » ici.</p>`);
        at = items.length ? 0 : -1;
      }
      const n = liste.length;
      parts.push(`<div class="otr-pied-ici"><span>${n.toLocaleString('fr-FR')} ${esc(quoi)}</span>
        <button type="button" class="otr-partout" data-partout>${svg(I.loupe)}${q ? `« ${esc(q)} » dans toutes les apps` : 'Dans toutes les apps'}</button></div>`);
      menu.innerHTML = parts.join('');
      marquer();
    }
    function montrer() {
      if (!ouvert()) { menu.hidden = false; champ.setAttribute('aria-expanded', 'true'); }
      placer(); dessiner();
    }
    function fermer() { if (!ouvert()) return; menu.hidden = true; champ.setAttribute('aria-expanded', 'false'); champ.removeAttribute('aria-activedescendant'); }
    const auDashboard = (m) => { if (parent && window.parent !== window) window.parent.postMessage(m, parent); };
    function choisir(k) {
      const e = items[k];
      if (!e) return;
      fermer();
      champ.value = '';
      champ.dispatchEvent(new Event('input', { bubbles: true }));
      if (prise()) auDashboard({ olda: 'chercher-fini' }); else champ.blur();
      try { opts.ouvrir?.(e); } catch (err) { console.error(err); }
    }
    function partout() {
      const q = champ.value.trim();
      fermer();
      if (prise()) { auDashboard({ olda: 'chercher-partout', q }); return; }
      champ.blur();
      ouvrir(q);
    }
    function touche(e) {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!ouvert()) { montrer(); return; }
        if (!items.length) return;
        at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % items.length; marquer();
      } else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.altKey) { partout(); return; }
        if (ouvert() && at >= 0) choisir(at); else montrer();
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (prise()) { fermer(); return; }
        if (champ.value) { champ.value = ''; champ.dispatchEvent(new Event('input', { bubbles: true })); } else { fermer(); champ.blur(); }
      }
    }
    champ.addEventListener('keydown', touche, true);
    champ.addEventListener('focus', () => { if (!prise()) montrer(); });
    champ.addEventListener('input', () => {
      if (!prise() && document.activeElement !== champ) return;
      cancelAnimationFrame(rafD); rafD = requestAnimationFrame(() => { if (ouvert() || champ.value.trim()) montrer(); });
    });
    menu.addEventListener('pointerdown', (e) => { e.preventDefault(); tient = true; });   // le champ garde la main
    menu.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);   // vignette absente : l'icône vide
    addEventListener('pointerup', () => setTimeout(() => { tient = false; }, 0), true);
    menu.addEventListener('click', (e) => {
      if (e.target.closest('[data-partout]')) { partout(); return; }
      const n = e.target.closest('[data-k]');
      if (n) choisir(Number(n.dataset.k));
    });
    menu.addEventListener('pointermove', (e) => { const n = e.target.closest('[data-k]'); if (n && Number(n.dataset.k) !== at) { at = Number(n.dataset.k); marquer(); } });
    document.addEventListener('pointerdown', (e) => { if (ouvert() && !menu.contains(e.target) && e.target !== champ) fermer(); }, true);
    addEventListener('resize', () => { if (ouvert()) placer(); });
    addEventListener('scroll', (e) => { if (ouvert() && !menu.contains(e.target)) placer(); }, true);
    // Le Dashboard : il tape dans son champ (barre.js remplit le nôtre), dit où le menu doit pendre, et quand fermer.
    const OK = /^(https:\/\/dockbearolda\.github\.io|https:\/\/olda\.myolda\.com|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
    addEventListener('message', (e) => {
      if (e.source !== window.parent || window.parent === window || !OK.test(e.origin) || !e.data) return;
      const t = e.data.olda;
      if (t === 'chercher') {
        parent = e.origin;
        const d = e.data;
        if (Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.w)) geo = { x: d.x, y: d.y, w: d.w };
        if (typeof d.q === 'string' && champ.value !== d.q) champ.value = d.q;
        if (d.ouvert || d.q) montrer(); else fermer();
      } else if (t === 'chercher-fermer') { if (!tient) fermer(); }
    });
    ici = { champ, montrer };
    return { maj() { if (ouvert()) dessiner(); }, champ };
  }

  // ================================================================ LE CHAMP « CLIENT » D'UN FORMULAIRE
  // Au focus : les derniers clients ajoutés. En tapant : les clients qui répondent (nom, société, code). Au choix : le nom
  // exact, la fiche liée (dataset.clientId), et les champs du formulaire encore vides remplis de ce que la fiche sait.
  // Taper autre chose ensuite délie la fiche (le projet ira à un client nouveau ou à celui du même nom).
  function lier(champ, opts = {}) {
    if (!champ || champ.__otr) return champ?.__otr;
    const racine = champ.getRootNode();
    styler(racine);
    // enLigne : la liste pousse ce qui suit au lieu de flotter (une fenêtre qui défile la couperait).
    const parent = champ.parentElement;
    if (!opts.enLigne && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    const sugg = document.createElement('div');
    sugg.className = 'otr-sugg' + (opts.enLigne ? ' otr-sugg-ligne' : '');
    sugg.hidden = true;
    sugg.id = 'otr' + (++nUid) + '-s';
    sugg.setAttribute('role', 'listbox');
    champ.after(sugg);
    champ.setAttribute('role', 'combobox');
    champ.setAttribute('aria-autocomplete', 'list');
    champ.setAttribute('aria-controls', sugg.id);
    champ.setAttribute('aria-expanded', 'false');
    champ.setAttribute('autocomplete', 'off');
    let items = [], at = -1, choisi = null, pose = false;
    const montrer = (on) => { sugg.hidden = !on || !items.length; champ.setAttribute('aria-expanded', String(!sugg.hidden)); };
    const marquer = () => {
      sugg.querySelectorAll('[data-k]').forEach((n) => n.setAttribute('aria-selected', String(Number(n.dataset.k) === at)));
      const n = sugg.querySelector(`[data-k="${at}"]`);
      if (n) { n.id = sugg.id + '-' + at; champ.setAttribute('aria-activedescendant', n.id); n.scrollIntoView({ block: 'nearest' }); }
      else champ.removeAttribute('aria-activedescendant');
    };
    function dessiner() {
      const q = champ.value.trim(), d = prepare();
      if (choisi && cle(q) === cle(choisi.nom)) { items = []; montrer(false); return; }
      if (!squelette(q)) {
        items = [...d.clients].sort((a, b) => String(b.cree || '').localeCompare(String(a.cree || ''))).slice(0, 6);
        sugg.innerHTML = items.length ? groupe('Clients OLDA · derniers ajoutés') + items.map((c, k) => ligneClient(c, q, k)).join('') : '';
      } else {
        // Les clients d'abord ; dessous, les entreprises de l'île qui répondent (pas encore clientes).
        const cl = classer(d.clients, champsClient, q).slice(0, 6);
        const noms = new Set(cl.map((c) => cle(c.nom)));
        const an = classer(donnees?.annuaire || [], champsAnnuaire, q).filter((a) => !noms.has(cle(a.nom))).slice(0, 5).map((a) => ({ ...a, annuaire: true }));
        items = [...cl, ...an];
        sugg.innerHTML = (cl.length ? groupe('Clients OLDA') : '') + cl.map((c, k) => ligneClient(c, q, k)).join('')
          + (an.length ? groupe('Entreprises SXM et St Barth') + an.map((a, k) => ligneAnnuaire(a, q, cl.length + k)).join('') : '');
      }
      at = items.length && squelette(q) ? 0 : -1;
      marquer();
      montrer(document.activeElement === champ || racine.activeElement === champ);
    }
    // Une entreprise de l'annuaire : son nom, ses contacts dans les champs vides, pas de fiche (elle naît à l'enregistrement).
    function choisirEntreprise(a) {
      choisi = a; pose = true;
      champ.value = a.nom; delete champ.dataset.clientId;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
      pose = false;
      items = []; montrer(false);
      const f = { id: null, nom: a.nom, telephone: a.tel || '', email: a.mail || '', adresse: a.adr || a.q || '', activite: a.act || '' };
      for (const [k, el] of Object.entries(opts.remplir || {})) {
        if (el && f[k] && !String(el.value || '').trim()) { el.value = f[k]; el.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      opts.choisi?.(f);
    }
    async function choisir(c) {
      if (c.annuaire) return choisirEntreprise(c);
      choisi = c; pose = true;
      champ.value = c.nom;
      if (!String(c.id).startsWith('local:')) champ.dataset.clientId = c.id; else delete champ.dataset.clientId;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
      pose = false;
      items = []; montrer(false);
      let f = null;
      if (champ.dataset.clientId) try { f = await fiche(c.id); } catch (_) { /* fiche muette : le nom suffit */ }
      for (const [k, el] of Object.entries(opts.remplir || {})) {
        if (el && f?.[k] && !String(el.value || '').trim()) { el.value = f[k]; el.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      opts.choisi?.(f || { id: champ.dataset.clientId || null, nom: c.nom });
    }
    champ.addEventListener('focus', () => { charger(); dessiner(); });
    champ.addEventListener('input', () => { if (pose) return; if (choisi && cle(champ.value) !== cle(choisi.nom)) { choisi = null; delete champ.dataset.clientId; } dessiner(); });
    champ.addEventListener('blur', () => setTimeout(() => montrer(false), 120));
    champ.addEventListener('keydown', (e) => {
      if (sugg.hidden || e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % items.length; marquer(); }
      else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); e.stopPropagation(); choisir(items[at]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); montrer(false); }
    });
    sugg.addEventListener('pointerdown', (e) => e.preventDefault());   // le champ garde le focus
    sugg.addEventListener('click', (e) => { const n = e.target.closest('[data-k]'); if (n) choisir(items[Number(n.dataset.k)]); });
    const abo = () => { if (!sugg.isConnected) { abonnes.delete(abo); return; } if (!sugg.hidden || racine.activeElement === champ) dessiner(); };
    abonnes.add(abo);
    // Branché sur un champ qui a déjà le focus (une fenêtre qui s'ouvre) : les derniers clients tout de suite.
    if (racine.activeElement === champ) { charger(); dessiner(); }
    return (champ.__otr = { clientId: () => champ.dataset.clientId || null });
  }

  // ================================================================ LES STYLES (jetons d'olda.css)
  const CSS = `
.otr-g{padding:12px 12px 4px;font-size:var(--fs-mini,12px);font-weight:var(--graisse-note,600);letter-spacing:.04em;text-transform:uppercase;color:var(--faint,#63717d)}
.otr-l{width:100%;display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 12px;border:0;border-radius:var(--radius-ligne,14px);background:none;color:var(--ink,#202930);font:inherit;text-align:left;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.otr-l[aria-selected="true"]{background:var(--duck-voile,rgba(74,98,116,.08))}
.otr-l-olda{box-shadow:inset 0 0 0 1.5px var(--duck,#4a6274)}.otr-l-olda+.otr-l-olda{margin-top:4px}
@media (hover:hover){.otr-l:hover{background:var(--hover,rgba(74,98,116,.07))}}
.otr-l:active{background:var(--press,rgba(74,98,116,.12))}
.otr-l:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}
.otr-ic{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--element,rgba(74,98,116,.05));color:var(--duck,#4a6274)}
.otr-ic-client{background:var(--duck-voile,rgba(74,98,116,.08))}
.otr-ic svg,.otr-suite svg,.otr-champ svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.otr-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.otr-t b{font-size:var(--fs-texte,16px);font-weight:var(--graisse-note,600);line-height:1.3;overflow-wrap:anywhere}
.otr-t small{font-size:var(--fs-note,14px);color:var(--muted,#4e5d69);line-height:1.35;overflow-wrap:anywhere}
.otr-t mark{background:var(--warn-bg,#fdf3e5);color:inherit;border-radius:4px}
.otr-suite{flex:none;color:var(--faint,#63717d);display:grid;place-items:center}
.otr-pil{flex:none;display:inline-flex;align-items:center;min-height:26px;padding:0 10px;border-radius:var(--pilule,999px);font-size:var(--fs-mini,12px);font-weight:var(--graisse-note,600);white-space:nowrap;background:var(--element,rgba(74,98,116,.05));color:var(--muted,#4e5d69)}
.otr-pil[data-ton="ok"]{background:var(--ok-bg,#e6f4ea);color:var(--ok,#137333)}
.otr-pil[data-ton="attente"]{background:var(--warn-bg,#fdf3e5);color:var(--warn,#b45309)}
.otr-pil[data-ile]{min-width:64px;justify-content:center}
.otr-pil[data-ile="sbh"]{background:var(--duck-voile,rgba(74,98,116,.08));color:var(--duck,#4a6274)}
.otr-fiche h3 .otr-pil{vertical-align:middle;margin-left:4px}
.otr-pil[data-ton="danger"]{background:var(--danger-bg,#fce8e6);color:var(--danger,#c5221f)}
.otr-retour .otr-ic{background:none;color:var(--muted,#4e5d69)}
.otr-retour b{font-weight:var(--graisse-texte,400);color:var(--muted,#4e5d69)}
.otr-fiche{padding:4px 12px 8px}
.otr-fiche:empty{display:none}
.otr-fiche h3{margin:0;font-size:var(--fs-titre,20px);font-weight:var(--graisse-forte,700);line-height:1.25;overflow-wrap:anywhere}
.otr-fiche p{margin:4px 0 0;font-size:var(--fs-note,14px);color:var(--muted,#4e5d69);line-height:1.4;overflow-wrap:anywhere}
.otr-fiche a{color:var(--duck,#4a6274);font-weight:var(--graisse-note,600);text-decoration:none;display:inline-flex;align-items:center;min-height:44px}
.otr-fiche a:hover{text-decoration:underline}
.otr-vide{margin:0;padding:24px 16px;text-align:center;font-size:var(--fs-note,14px);color:var(--muted,#4e5d69);line-height:1.5}
.otr-champ{display:flex;align-items:center;gap:10px;height:48px;padding:0 16px;border-radius:var(--pilule,999px);background:var(--glass-strong,rgba(255,255,255,.78));border:1px solid var(--card-border,rgba(255,255,255,.7));box-shadow:var(--shadow);cursor:text;color:var(--faint,#63717d)}
.otr-champ:focus-within{box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45)),var(--shadow)}
.otr-champ input{flex:1;min-width:0;border:0;background:none;outline:none;font:inherit;font-size:var(--fs-texte,16px);color:var(--ink,#202930)}
.otr-champ input::-webkit-search-cancel-button{display:none}
.otr-barre{position:relative;font-family:var(--font,Inter,system-ui,sans-serif)}
.otr-panneau{position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:40;max-height:min(70vh,720px);overflow:auto;overscroll-behavior:contain;padding:8px;border-radius:var(--radius,22px);background:var(--glass-strong,#fff);border:1px solid var(--card-border,rgba(255,255,255,.7));box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28))}
@media (min-width:900px){.otr-barre .otr-panneau{right:auto;width:max(100%,520px);max-width:calc(100vw - 24px)}.otr-barre .otr-panneau.otr-a-droite{left:auto;right:0}}
.otr-riche{padding:0 4px 4px}
.otr-sugg{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:5;max-height:320px;overflow:auto;overscroll-behavior:contain;padding:6px;border-radius:var(--radius-menu,18px);background:var(--surface,#fff);border:1px solid var(--line-soft,#e4e9ed);box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));font-family:var(--font,Inter,system-ui,sans-serif)}
.otr-sugg .otr-l{min-height:52px}
.otr-sugg .otr-t{color:var(--ink,#202930)}.otr-sugg .otr-ic{color:var(--duck,#4a6274)}.otr-sugg .otr-suite{color:var(--faint,#63717d)}
.otr-sugg-ligne{position:static;max-height:none;margin-top:4px;box-shadow:none}

.otr-ici{position:fixed;z-index:2147482400;display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;padding:6px;border-radius:var(--radius-menu,18px);background:var(--surface,#fff);border:1px solid var(--line-soft,#e4e9ed);box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));font-family:var(--font,Inter,system-ui,sans-serif);color:var(--ink,#202930);text-align:left;animation:otr-ici var(--dur-1,.12s) var(--ease,cubic-bezier(.2,0,0,1))}
@keyframes otr-ici{from{opacity:0;transform:translateY(-4px)}}
@media (prefers-reduced-motion:reduce){.otr-ici{animation:none}}
.otr-ici .otr-l{min-height:52px;flex:none}
.otr-vign{overflow:hidden;border-radius:var(--radius-ligne,10px);background:var(--element,rgba(74,98,116,.05))}
.otr-vign img{width:100%;height:100%;object-fit:contain}
.otr-plus{margin:0;padding:8px 12px;font-size:var(--fs-note,14px);color:var(--muted,#4e5d69)}
.otr-pied-ici{position:sticky;bottom:-6px;display:flex;align-items:center;gap:12px;margin:4px -6px -6px;padding:4px 6px 4px 18px;border-top:1px solid var(--line-soft,#e4e9ed);background:var(--surface,#fff);font-size:var(--fs-note,14px);color:var(--muted,#4e5d69)}
.otr-pied-ici span{flex:1;min-width:0}
.otr-partout{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border:0;border-radius:var(--pilule,999px);background:none;color:var(--duck,#4a6274);font:inherit;font-weight:var(--graisse-note,600);cursor:pointer;text-align:right;overflow-wrap:anywhere}
.otr-partout svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
@media (hover:hover){.otr-partout:hover{background:var(--hover,rgba(74,98,116,.07))}}
.otr-partout:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}
.otr-panneau[hidden],.otr-sugg[hidden],.otr-racine[hidden],.otr-ici[hidden]{display:none!important}
.otr-tout .otr-ic{background:var(--duck-voile,rgba(74,98,116,.08))}
`;
  const CSS_FENETRE = `
:host{all:initial}
*{box-sizing:border-box;-webkit-font-smoothing:antialiased}
.otr-racine{font-family:var(--font,'Inter','Segoe UI',system-ui,sans-serif);color:var(--ink,#202930);font-variant-numeric:tabular-nums}
.otr-voile{position:fixed;inset:0;z-index:2147482500;background:var(--voile,rgba(32,41,48,.36))}
.otr-feuille{position:fixed;z-index:2147482501;left:50%;top:max(calc(var(--safe-t,0px) + 12px),10vh);transform:translateX(-50%);width:min(640px,calc(100vw - 32px));max-height:min(76vh,760px);display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:var(--radius-feuille,24px);background:var(--surface,#fff);box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28));animation:otr-entre var(--dur-2,.2s) var(--ease,cubic-bezier(.2,0,0,1))}
@keyframes otr-entre{from{opacity:0;transform:translate(-50%,-8px)}}
.otr-feuille .otr-champ{background:var(--surface,#fff);border:1px solid var(--line,#d6dde3);box-shadow:none}
.otr-feuille .otr-champ:focus-within{border-color:var(--duck-focus,#6b8191);box-shadow:var(--ring-doux,0 0 0 3px rgba(107,129,145,.22))}
.otr-liste{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.otr-pied{display:flex;gap:16px;justify-content:flex-end;padding:8px 8px 0;border-top:1px solid var(--line-soft,#e4e9ed);font-size:var(--fs-mini,12px);color:var(--faint,#63717d)}
kbd{font:inherit;font-weight:var(--graisse-note,600);padding:1px 6px;border-radius:4px;background:var(--element,rgba(74,98,116,.05))}
@media (pointer:coarse){.otr-pied{display:none}}
@media (prefers-reduced-motion:reduce){.otr-feuille{animation:none}}
`;
  const stylees = new WeakSet();
  function styler(racine) {
    const r = racine && racine.nodeType === 11 ? racine : document;
    if (stylees.has(r)) return;
    stylees.add(r);
    const s = document.createElement('style');
    s.className = 'olda-trouver';
    s.textContent = CSS;
    (r === document ? document.head : r).appendChild(s);
  }

  window.oldaTrouver = {
    ouvrir, barre, lier, ici: ici_, indexer, contact, telephoneDe, fiche, chercher: (q) => chercher(q), recents: () => recents(),
    precharger: () => charger(), configurer: (o) => Object.assign(config, o || {}),
  };
})();
