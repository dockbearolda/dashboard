/* BASE CLIENTS & PROJETS (07/12/2026) — voir l'en-tête de index.html.
   Tout se lit une fois (GET /base/index : toutes les fiches et tous les éléments, compacts) et se filtre ici, sans réseau :
   chaque frappe répond tout de suite. La fiche entière d'un client (ses notes) se lit à son ouverture.
   Écritures (UI optimiste, retour arrière si la base refuse) :
     PATCH /base/clients/<id>               { telephone?, notes?, categorie? }   (categorie : pro | oneshot | null = à classer)
     POST  /base/clients/categorie          { ids: [200 au plus], categorie }    (la sélection multiple : plusieurs clients d'un coup)
     PATCH /base/elements/<source>/<ref>    { prix?, secteur? }   (null : pas de prix / le secteur de l'app)
     DELETE /base/clients/<id>?partout=1    le client, ses projets dans les apps compris
     GET   /base/prospection                 les métiers de l'annuaire (joignables par e-mail) et les envois faits
     POST  /base/prospection/envois          { activite | null, sujet, texte }  un e-mail Brevo (280 au plus d'un coup)
     POST  /base/prospection/groupes/<g>/suite  le même message aux suivantes
   À l'ouverture, POST /base/sync : la base relit les apps, puis la page se remontre.
   Les bulles d'un projet BAT Studio (le BAT, son devis, leurs liens client, les logos) : lues dans BAT Studio par le
   relais /olda-bat/ du Dashboard — voir « LES BULLES DU PROJET » plus bas.
   LE BAT TOUT DE SUITE (17/12/2026, Charlie : « une base de données qu'on prend plaisir à utiliser, simple et efficace : si on
   a besoin de voir le BAT d'un client, ça doit être ultra rapide ») :
     · l'écran se dessine avec l'index gardé sur le poste, sans attendre ; GET /base/index?v= dit ensuite s'il a changé ;
     · la recherche trouve un client dans n'importe quelle liste (Pro, One Shot, À classer) ;
     · choisir un client ouvre son dernier projet ; son BAT s'affiche en haut de la fiche (l'adresse du BAT de chaque projet
       est gardée sur le poste : la fois suivante, il est là avant que BAT Studio ait répondu) ;
     · un clic, Entrée ou Espace : le BAT en grand dans l'appli ; ← → le projet d'à côté ; ↑ ↓ dans la liste ;
       taper n'importe où écrit dans la recherche.
   Ce qui se décide sans la page (chercher, ranger, garder) : logique.js, testé. */
(() => {
  const L = window.oldaBaseLogique;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, texte) => { const n = document.createElement(tag); if (cls) n.className = cls; if (texte != null) n.textContent = texte; return n; };
  const nb = (n, un, plusieurs) => n + ' ' + (n > 1 ? plusieurs : un);

  const SECTEURS = [{ id: 'dtf', nom: 'DTF' }, { id: 'trotec', nom: 'Trotec' }, { id: 'sous-traitance', nom: 'Sous-traitance' }, { id: 'autre', nom: 'Autre' }];
  // LA BASE EN DEUX (07/12/2026, Charlie : « la base client doit être séparée en 2 : client pro / client one shot ») : un client
  // est Pro ou One Shot (olda-base, `cat`). Les deux listes ne se mélangent jamais ; « À classer » n'existe que tant qu'un
  // client n'a pas de catégorie (BAT Studio la donne aux nouveaux, Modifier la choisit).
  const CATS = [{ id: 'pro', nom: 'Pro', titre: 'Clients Pro', tous: 'Tous les Pro' }, { id: 'oneshot', nom: 'One Shot', titre: 'Clients One Shot', tous: 'Tous les One Shot' },
    { id: '', nom: 'À classer', titre: 'Clients à classer', tous: 'Tous à classer' }];
  const nomCat = (id) => (CATS.find((c) => c.id === id) || CATS[2]);
  const catDe = (id) => etat.parId.get(id)?.cat || '';
  const nomSecteur = (id) => SECTEURS.find((s) => s.id === id)?.nom || 'Autre';
  const APPS = { bat: 'BAT Studio', laser: 'Trotec Maker', devis: 'Devis textile', planning: 'Planning', 'tarif-laser': 'Tarif Laser', planche: 'Gabarit OLDA', chiffrage: 'Chiffrage', pressage: 'Pressage' };
  const TYPES = { projet: 'Projet', bat: 'BAT', devis: 'Devis', opportunite: 'Opportunité', commande: 'Commande', chiffrage: 'Chiffrage', fiche: 'Fiche', gabarit: 'Gabarit' };
  const ETATS = { brouillon: ['Brouillon', ''], attente: ['En attente', 'warn'], modif: ['À modifier', 'warn'], valide: ['Validé', 'ok'], refuse: ['Refusé', 'danger'], termine: ['Terminé', 'ok'] };
  const EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const EUROS_RONDS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });   // une tuile du récap
  const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

  // LA CASSE NORMALISÉE (Charlie) : les clients en MAJUSCULES, les projets en minuscules, partout dans l'appli.
  const nomClient = (c) => (c?.nom || 'Sans nom').toLocaleUpperCase('fr-FR');
  const nomProjet = (e) => (e.titre || e.numero || TYPES[e.type] || 'projet').toLocaleLowerCase('fr-FR');
  const plat = L.plat;
  const cle = (e) => e.source + '|' + e.ref;
  const date = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : JOUR.format(d); };
  const euros = (n) => (typeof n === 'number' ? EUROS.format(n) : '');
  const somme = (liste) => liste.reduce((t, e) => t + (typeof e.prix === 'number' ? e.prix : 0), 0);
  const avecPrix = (liste) => liste.some((e) => typeof e.prix === 'number');

  const etat = {
    clients: [], parId: new Map(), elements: [],
    selection: null,   // Set des ids cochés quand « Sélectionner » est ouvert, sinon null
    prospection: null, // { vue, activite, groupe, envoi } quand « Prospection » est ouvert, sinon null
    ancre: '',         // le dernier client coché (Maj + clic : la plage jusqu'ici)
    ordre: [],         // les clients visibles à gauche, dans l'ordre affiché
    tri: lireTri(),    // l'ordre des clients : 'az' (A → Z) ou 'recent' (dernière modification d'abord), gardé sur ce poste
    cat: 'pro',        // la liste affichée : 'pro', 'oneshot', ou '' (à classer)
    limite: false,     // pendant une recherche : restreinte à la liste choisie (sinon elle cherche dans toutes)
    client: '',        // l'id du client choisi à gauche, '' = tous
    secteur: '',       // '' = tous
    q: '',
    choisi: null,      // la clé du projet choisi au centre
    ordreProjets: [],  // les clés des projets du centre, dans l'ordre affiché (les flèches)
    fiches: new Map(), // id → fiche entière (notes), lue à l'ouverture
    supprimes: new Set(), // les ids supprimés depuis cette page : une synchro partie avant ne les fait pas revenir à l'écran
    version: '',       // la version de l'index affiché (GET /index?v= : la base dit seulement s'il a changé)
    premier: true,     // le premier dessin lit l'adresse (?client=…) ; les suivants gardent l'écran tel qu'il est
  };

  // ------------------------------------------------------------ LA BASE
  async function api(chemin, options = {}) {
    const r = await fetch('/base' + chemin, { cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', 'X-Olda': '1', ...(options.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'La base commune ne répond pas (' + r.status + ').');
    return d;
  }

  // L'index → l'écran. Le premier dessin lit l'adresse ; les suivants (la base a changé) gardent l'écran tel qu'il est :
  // le client et le projet choisis, la recherche en cours, la ligne qui a le focus.
  function poser(d) {
    etat.version = String(d.version || '');
    etat.clients = (d.clients || []).filter((c) => !etat.supprimes.has(c.id)).sort((a, b) => nomClient(a).localeCompare(nomClient(b), 'fr'));
    etat.parId = new Map(etat.clients.map((c) => [c.id, c]));
    etat.elements = (d.elements || []).filter((e) => etat.parId.has(e.c));
    for (const e of etat.elements) e.mots_ = plat([nomProjet(e), e.numero, e.reference, e.mots, TYPES[e.type], APPS[e.source], nomSecteur(e.secteur), ETATS[e.etat]?.[0]].join(' '));
    for (const c of etat.clients) { c.mots_ = plat([c.nom, c.code, c.societe, c.tel].join(' ')); c.maj_ = String(c.cree || ''); }
    // « Récents » = la dernière activité d'un client : le plus récent de ses projets, sinon sa création. Pas la date de sa
    // fiche : un classement Pro / One Shot (même automatique, souvent des dizaines d'un coup) la change pour tous et les
    // remettait à égalité, donc dans l'ordre alphabétique (Charlie, 07/12/2026).
    for (const e of etat.elements) { const c = etat.parId.get(e.c); if (String(e.maj || '') > c.maj_) c.maj_ = String(e.maj); }
    if (etat.selection) for (const id of [...etat.selection]) if (!etat.parId.has(id)) etat.selection.delete(id);
    if (etat.premier) { etat.premier = false; lireAdresse(); }
    else {
      if (etat.client && !etat.parId.has(etat.client)) etat.client = '';
      if (etat.choisi && !projetChoisi()) etat.choisi = null;
    }
    const a = document.activeElement;
    const cleFocus = a?.closest?.('#bc-projets') ? a.dataset.cle : null, idFocus = a?.closest?.('#bc-clients') ? a.dataset.id : null;
    tout();
    if (cleFocus) ligneDe(cleFocus)?.focus({ preventScroll: true });
    else if (idFocus != null) document.querySelector(`#bc-clients [data-id="${CSS.escape(idFocus)}"]`)?.focus({ preventScroll: true });
  }
  // La base : seulement si elle a changé depuis l'index affiché (sinon elle répond { inchange } en quelques octets).
  async function charger() {
    try {
      const d = await api('/index' + (etat.version ? '?v=' + encodeURIComponent(etat.version) : ''));
      if (d.inchange) return;
      L.garderCache(localStorage, d);   // avant poser : le poste garde l'index tel que la base l'a rendu (sans l'annuaire)
      poser(d);
    } catch (err) {
      // Déjà un écran (l'index gardé sur le poste) : on le laisse, la base le complétera à la prochaine ouverture.
      if (!etat.version) {
        $('#bc-n-clients').textContent = 'Base indisponible';
        $('#bc-projets').replaceChildren(vide('La base commune ne répond pas. Rechargez la page dans un instant.'));
      }
      oldaMessages?.toast(err.message, { erreur: true });
    }
  }

  // ------------------------------------------------------------ LES FILTRES (logique.js)
  // La recherche cherche dans toutes les listes ; sans recherche, en mode Sélectionner (on range ce qu'on voit), ou quand
  // on a choisi une liste pendant la recherche (`limite`), seulement dans la liste affichée.
  const enRecherche = () => L.mots(etat.q).length > 0;
  const parListe = () => !enRecherche() || etat.limite || !!etat.selection;
  const filtres = () => ({ q: etat.q, cat: etat.cat, limite: parListe(), client: etat.client, secteur: etat.secteur });
  // Les projets, tous filtres appliqués sauf ceux qu'on demande d'ignorer (pour compter les secteurs et les clients).
  const projets = ({ sansSecteur = false, sansClient = false, sansCat = false } = {}) =>
    L.projets(etat.elements, etat.parId, filtres(), { secteur: sansSecteur, client: sansClient, cat: sansCat });

  // ------------------------------------------------------------ À GAUCHE : LES CLIENTS
  // L'ORDRE (07/12/2026, Charlie : « les clients, on doit pouvoir les afficher de façon discrète par date de dernière modif,
  // ou par ordre alphabétique ») : un mot cliquable sous « Clients », « A → Z » ou « Récents ». Le même ordre au centre.
  function lireTri() { try { return localStorage.getItem('bc_tri') === 'recent' ? 'recent' : 'az'; } catch (_) { return 'az'; } }
  const alpha = (a, b) => nomClient(a).localeCompare(nomClient(b), 'fr');
  const ordreClients = (a, b) => (etat.tri === 'recent' && b.maj_.localeCompare(a.maj_)) || alpha(a, b);
  function rendreTri() {
    const b = $('#bc-tri'), recent = etat.tri === 'recent';
    b.textContent = recent ? 'Récents' : 'A → Z';
    b.title = recent ? 'Classés par dernière modification. Cliquer : de A à Z' : 'Classés de A à Z. Cliquer : les derniers modifiés d’abord';
  }
  $('#bc-tri').onclick = () => {
    etat.tri = etat.tri === 'recent' ? 'az' : 'recent';
    try { localStorage.setItem('bc_tri', etat.tri); } catch (_) {}
    rendreTri(); rendreClients(); rendreProjets();
  };
  rendreTri();
  // Les clients d'une catégorie qui répondent : un projet qui répond, ou son nom (et qu'aucun secteur n'est imposé).
  const clientsVisibles = (cat) => L.clientsVisibles(cat, etat.clients, etat.elements, etat.parId, filtres());
  function rendreCategories() {
    const reste = etat.clients.some((c) => !c.cat);
    // « À classer » n'apparaît que s'il y en a (ou si on y est encore : le dernier vient d'être classé).
    const cats = CATS.filter((c) => c.id || reste || etat.cat === '');
    const frag = document.createDocumentFragment();
    for (const c of cats) {
      const b = el('button');
      b.type = 'button';
      // Pendant une recherche dans toutes les listes, aucune n'est enfoncée : chacune dit combien de clients y répondent.
      b.setAttribute('aria-pressed', String(parListe() && etat.cat === c.id));
      b.append(el('span', '', c.nom), el('span', 'bc-compte', String(clientsVisibles(c.id).length)));
      b.onclick = () => choisirListe(c.id);
      frag.append(b);
    }
    $('#bc-cats').replaceChildren(frag);
  }
  // Une liste choisie. Pendant une recherche, elle restreint la recherche à cette liste ; un second appui la rend à toutes.
  function choisirListe(id) {
    if (enRecherche() && !etat.selection && !etat.prospection) {
      etat.limite = !(etat.limite && etat.cat === id);
      etat.cat = id;
    } else {
      if (etat.cat === id && !etat.prospection) return;
      etat.cat = id; etat.limite = false;
    }
    etat.prospection = null; etat.client = ''; etat.choisi = null; etat.selection?.clear();
    garderAdresse(); tout();
  }
  function rendreClients() {
    const liste = projets({ sansClient: true });
    const n = new Map();
    for (const e of liste) n.set(e.c, (n.get(e.c) || 0) + 1);
    // La liste choisie ; pendant une recherche dans toutes, chacune sous son nom (Pro, One Shot, À classer), vides omises.
    const groupes = (parListe() ? [etat.cat] : CATS.map((c) => c.id))
      .map((cat) => ({ cat, clients: clientsVisibles(cat).sort(ordreClients) }))
      .filter((g, _, tous) => tous.length === 1 || g.clients.length);
    const visibles = groupes.flatMap((g) => g.clients);
    etat.ordre = visibles.map((c) => c.id);
    const frag = document.createDocumentFragment();
    if (etat.selection) {
      frag.append(ligneCase('', 'Tout sélectionner', visibles.length));
      for (const c of visibles) frag.append(ligneCase(c.id, nomClient(c), n.get(c.id) || 0));
    } else {
      frag.append(lienClient('', parListe() ? nomCat(etat.cat).tous : 'Tous les résultats', liste.length));
      for (const g of groupes) {
        if (!parListe()) frag.append(el('p', 'olda-nav__groupe bc-groupe-liste', nomCat(g.cat).nom));
        for (const c of g.clients) frag.append(lienClient(c.id, nomClient(c), n.get(c.id) || 0));
      }
    }
    const cherche = enRecherche() || !!etat.secteur;
    if (!visibles.length) frag.append(el('p', 'olda-cote__note bc-rien', cherche ? 'Aucun client ne répond.' : 'Aucun client ' + (etat.cat === 'pro' ? 'Pro' : etat.cat === 'oneshot' ? 'One Shot' : 'à classer') + '.'));
    $('#bc-clients').replaceChildren(frag);
    $('#bc-n-clients').textContent = nb(visibles.length, 'client', 'clients') + (cherche ? (visibles.length > 1 ? ' trouvés' : ' trouvé') : '');
  }
  function lienClient(id, nom, nombre) {
    const b = el('button', 'olda-nav__lien');
    b.type = 'button'; b.dataset.id = id;
    if (etat.client === id) b.setAttribute('aria-current', 'true');
    b.append(el('span', 'bc-nom', nom), el('span', 'olda-nav__compte', String(nombre)));
    b.onclick = () => choisirClient(id);
    return b;
  }
  // ------------------------------------------------------------ SÉLECTIONNER PLUSIEURS CLIENTS (07/12/2026)
  // Charlie : « sélectionner plusieurs clients pour les passer en Pro ou One Shot ultra rapidement ». « Sélectionner » met la liste
  // en cases à cocher : un clic coche, Maj + clic coche toute la plage, « Tout sélectionner » prend ceux qui répondent à la recherche.
  // À droite, un clic sur Pro / One Shot les range tous (une seule écriture) ; la sélection se vide, on enchaîne avec les suivants.
  function ligneCase(id, nom, nombre) {
    const b = el('button', 'olda-nav__lien bc-choix');
    b.type = 'button'; b.dataset.id = id;
    const c = el('span', 'bc-case');
    c.setAttribute('aria-hidden', 'true');
    b.append(c, el('span', 'bc-nom', nom), el('span', 'olda-nav__compte', String(nombre)));
    b.onclick = (ev) => cocher(id, ev.shiftKey);
    majCase(b);
    return b;
  }
  const toutCoche = () => etat.ordre.length > 0 && etat.ordre.every((id) => etat.selection.has(id));
  function majCase(b) {
    const coche = b.dataset.id ? etat.selection.has(b.dataset.id) : toutCoche();
    b.setAttribute('aria-pressed', String(coche));
    b.firstChild.replaceChildren(...(coche ? [el('span', 'olda-i olda-i--valider')] : []));
  }
  // La mise à jour se fait sur place : le bouton cliqué garde le focus (clavier) et la colonne ne bouge pas.
  function cocher(id, plage) {
    const s = etat.selection, ordre = etat.ordre;
    if (!id) {
      if (toutCoche()) ordre.forEach((x) => s.delete(x)); else ordre.forEach((x) => s.add(x));
    } else if (plage && etat.ancre && ordre.includes(etat.ancre) && ordre.includes(id)) {
      const [a, z] = [ordre.indexOf(etat.ancre), ordre.indexOf(id)].sort((x, y) => x - y);
      const veut = !s.has(id);
      for (const x of ordre.slice(a, z + 1)) { if (veut) s.add(x); else s.delete(x); }
    } else if (s.has(id)) s.delete(id); else s.add(id);
    if (id) etat.ancre = id;
    document.querySelectorAll('#bc-clients .bc-choix').forEach(majCase);
    rendreFiche();
  }
  function ouvrirSelection() {
    etat.selection = new Set(); etat.ancre = ''; etat.client = ''; etat.choisi = null; etat.prospection = null;
    garderAdresse(); tout();
  }
  function fermerSelection() { etat.selection = null; etat.ancre = ''; tout(); }
  $('#bc-selection').onclick = () => (etat.selection ? fermerSelection() : ouvrirSelection());
  // Les clients cochés passent dans la liste choisie. UI optimiste : ils changent de liste tout de suite, retour arrière si la base refuse.
  async function classer(cat) {
    const ids = [...etat.selection].filter((id) => etat.parId.has(id) && (etat.parId.get(id).cat || '') !== cat);
    if (!ids.length) { resultat('Rien n’a changé.'); return; }
    const avant = ids.map((id) => [id, etat.parId.get(id).cat]);
    for (const id of ids) etat.parId.get(id).cat = cat || undefined;
    etat.selection.clear(); etat.ancre = '';
    tout();
    const ou = cat ? 'en ' + nomCat(cat).nom : 'dans À classer';
    resultat(ids.length + (ids.length > 1 ? ' clients passés ' : ' client passé ') + ou + '.');
    try {
      await api('/clients/categorie', { method: 'POST', body: JSON.stringify({ ids, categorie: cat || null }) });
    } catch (err) {
      for (const [id, c] of avant) { const x = etat.parId.get(id); if (x) x.cat = c; }
      tout();
      resultat('Pas classés.');
      oldaMessages.toast(err.message, { erreur: true });
    }
  }
  function rendreSelection() {
    const boite = $('#bc-fiche'), coches = [...etat.selection].map((id) => etat.parId.get(id)).filter(Boolean);
    $('#bc-t-fiche').textContent = 'Sélection';
    $('#bc-n-fiche').textContent = coches.length ? coches.length + (coches.length > 1 ? ' clients cochés' : ' client coché') : '';
    if (!coches.length) { boite.replaceChildren(vide('Cochez les clients à ranger, puis choisissez Pro ou One Shot.')); return; }
    const frag = document.createDocumentFragment();
    const ranger = el('section', 'bc-bloc');
    ranger.append(el('h3', 'olda-intertitre', 'Ranger dans'));
    const tuiles = el('div', 'm-tuiles bc-rangement');
    for (const c of CATS.filter((x) => x.id !== etat.cat)) {
      const b = el('button', 'm-tuile', c.nom);
      b.type = 'button';
      b.onclick = () => classer(c.id);
      tuiles.append(b);
    }
    ranger.append(tuiles);
    const liste = el('section', 'bc-bloc');
    liste.append(el('h3', 'olda-intertitre', 'Clients cochés'));
    for (const c of coches.slice(0, 8)) liste.append(el('p', 'bc-coche', nomClient(c)));
    if (coches.length > 8) liste.append(el('p', 'bc-coche bc-muet', '+ ' + (coches.length - 8) + ' autres'));
    frag.append(ranger, liste);
    boite.replaceChildren(frag);
  }

  // ------------------------------------------------------------ LA PROSPECTION (08/12/2026)
  // Charlie : « Loïc envoie un mail de prospection à toutes les adresses, classées par catégorie (restaurants, BTP…) — je voudrais
  // qu'on puisse le faire directement depuis la base client ». Les entreprises de Saint-Martin sont dans l'annuaire de la base,
  // jamais dans la liste des clients : ici on ne voit que leurs métiers et ce qui leur a été envoyé. L'envoi passe par Brevo
  // (lien de désinscription automatique) ; ni les clients ni les désinscrits ne reçoivent rien, et personne deux fois le même message.
  // 280 au plus d'un coup (la limite gratuite du jour) : « Continuer » envoie le même message aux suivantes.
  const TOUTES = 'Toutes les entreprises';
  async function ouvrirProspection() {
    etat.selection = null; etat.ancre = ''; etat.client = ''; etat.choisi = null;
    etat.prospection = { vue: null, activite: null, groupe: null, envoi: false };
    garderAdresse(); tout();
    await lireProspection();
  }
  function fermerProspection() { etat.prospection = null; garderAdresse(); tout(); }
  $('#bc-prospection').onclick = () => (etat.prospection ? fermerProspection() : ouvrirProspection());
  async function lireProspection() {
    try {
      const vue = await api('/prospection');
      if (!etat.prospection) return;
      etat.prospection.vue = vue;
    } catch (err) {
      if (!etat.prospection) return;
      etat.prospection.vue = { erreur: err.message };
    }
    rendreProjets(); rendreFiche();
  }
  const metier = (activite) => etat.prospection?.vue?.activites?.find((a) => a.activite === activite);
  const joignables = (activite) => (activite ? metier(activite)?.joignables || 0 : (etat.prospection?.vue?.activites || []).reduce((t, a) => t + a.joignables, 0));
  const groupeChoisi = () => etat.prospection?.vue?.groupes?.find((g) => g.groupe === etat.prospection.groupe) || null;
  const ETATS_ENVOI = { preparation: ['En préparation', 'warn'], envoyee: ['Envoyé', 'ok'], erreur: ['Raté', 'danger'] };

  function rendreProspection() {
    const P = etat.prospection, vue = P.vue, boite = $('#bc-projets');
    $('#bc-t-projets').textContent = 'Prospection';
    if (!vue) { $('#bc-resume').textContent = ''; boite.replaceChildren(vide('Chargement des entreprises de Saint-Martin et Saint-Barth')); return; }
    if (vue.erreur) { $('#bc-resume').textContent = ''; boite.replaceChildren(vide(vue.erreur)); return; }
    const total = vue.activites.reduce((t, a) => t + a.entreprises, 0);
    $('#bc-resume').textContent = nb(joignables(null), 'entreprise joignable', 'entreprises joignables') + ' par e-mail, sur ' + total + ' entreprises à Saint-Martin et Saint-Barth';
    const frag = document.createDocumentFragment();
    frag.append(el('h2', 'olda-intertitre', 'À qui écrire'));
    const ul = el('div', 'olda-liste');
    for (const a of [{ activite: null, entreprises: total, joignables: joignables(null) }, ...vue.activites]) {
      const b = ligneProspection(a.activite || TOUTES, nb(a.entreprises, 'entreprise', 'entreprises') + ' dans l’annuaire', a.joignables,
        !P.groupe && P.activite === a.activite);
      b.onclick = () => { P.activite = a.activite; P.groupe = null; rendreProspection(); rendreFiche(); };
      ul.append(b);
    }
    frag.append(ul);
    if (vue.groupes.length) {
      frag.append(el('h2', 'olda-intertitre bc-prosp-titre', 'Envois'));
      const ug = el('div', 'olda-liste');
      for (const g of vue.groupes) {
        const detail = [g.activite || TOUTES, date(g.dernier), nb(g.envoyes, 'envoyé', 'envoyés'), g.ouverts && nb(g.ouverts, 'ouvert', 'ouverts'),
          g.desinscrits && nb(g.desinscrits, 'désinscrit', 'désinscrits')].filter(Boolean).join(' · ');
        const b = ligneProspection(g.sujet, detail, null, P.groupe === g.groupe, ETATS_ENVOI[g.etat]);
        b.onclick = () => { P.groupe = g.groupe; rendreProspection(); rendreFiche(); };
        ug.append(b);
      }
      frag.append(ug);
    }
    boite.replaceChildren(frag);
  }
  function ligneProspection(nom, detail, n, choisi, etatEnvoi) {
    const b = el('button', 'olda-ligne bc-ligne');
    b.type = 'button';
    if (choisi) b.setAttribute('aria-current', 'true');
    const texte = el('span', 'bc-ligne__texte');
    texte.append(el('span', 'olda-ligne__nom', nom), el('span', 'olda-ligne__note', detail));
    const fin = el('span', 'olda-ligne__fin');
    if (etatEnvoi) fin.append(el('span', 'olda-pastille olda-pastille--' + etatEnvoi[1], etatEnvoi[0]));
    if (n != null) fin.append(el('span', 'bc-prosp-n' + (n ? '' : ' bc-prosp-n--vide'), n ? nb(n, 'e-mail', 'e-mails') : 'Aucun e-mail'));
    b.append(texte, fin);
    return b;
  }

  function ficheProspection() {
    const P = etat.prospection, vue = P.vue, boite = $('#bc-fiche'), bouton = $('#bc-modifier'), g = groupeChoisi();
    const frag = document.createDocumentFragment();
    bouton.disabled = true;
    if (!vue || vue.erreur) {
      $('#bc-t-fiche').textContent = 'Prospection'; $('#bc-n-fiche').textContent = '';
      bouton.textContent = 'Écrire aux entreprises';
      boite.replaceChildren(vide(vue ? 'La prospection ne répond pas.' : 'Chargement'));
      return;
    }
    if (!vue.brevo) {
      const a = el('p', 'bc-alerte', 'L’envoi n’est pas encore branché : il manque la clé Brevo dans la base commune. Les envois partiront dès qu’elle y sera.');
      frag.append(a);
    }
    if (g) {
      $('#bc-t-fiche').textContent = g.sujet;
      $('#bc-n-fiche').textContent = [g.activite || TOUTES, date(g.debut)].join(' · ');
      const bloc = el('section', 'bc-bloc');
      bloc.append(el('h3', 'olda-intertitre', 'Suivi'));
      const st = rangee('Statut', '');
      st.lastChild.replaceChildren(el('span', 'olda-pastille olda-pastille--' + ETATS_ENVOI[g.etat][1], ETATS_ENVOI[g.etat][0]));
      bloc.append(st);
      bloc.append(rangee('Envoyés', String(g.envoyes)), rangee('Ouverts', String(g.ouverts)), rangee('Cliqués', String(g.cliques)),
        rangee('Rebonds', String(g.rebonds)), rangee('Désinscrits', String(g.desinscrits)));
      if (g.attente) bloc.append(rangee('En attente', String(g.attente)));
      bloc.append(rangee('Restants', String(g.restants)));
      if (g.erreur) bloc.append(el('p', 'bc-alerte', g.erreur));
      frag.append(bloc);
      const aide = el('section', 'bc-bloc');
      aide.append(el('h3', 'olda-intertitre', 'Continuer'));
      aide.append(el('p', 'bc-texte', g.restants
        ? 'Le même message part aux ' + nb(Math.min(g.restants, vue.quota), 'entreprise suivante', 'entreprises suivantes') + '. Celles qui l’ont déjà reçu, les clients et les désinscrits sont laissés de côté.'
        : 'Toutes les entreprises joignables de ce métier ont reçu ce message.'));
      frag.append(aide);
      bouton.textContent = g.restants ? 'Envoyer aux ' + Math.min(g.restants, vue.quota) + ' suivantes' : 'Tout est envoyé';
      bouton.disabled = !g.restants || !vue.brevo || P.envoi || g.etat === 'preparation';
    } else {
      const n = joignables(P.activite), m = P.activite ? metier(P.activite) : null;
      $('#bc-t-fiche').textContent = P.activite || TOUTES;
      $('#bc-n-fiche').textContent = nb(n, 'joignable par e-mail', 'joignables par e-mail') + (m ? ' · ' + nb(m.entreprises, 'entreprise', 'entreprises') : '');
      const bloc = el('section', 'bc-bloc');
      bloc.append(el('h3', 'olda-intertitre', 'Comment ça part'));
      bloc.append(el('p', 'bc-texte', 'Un e-mail à chaque entreprise, envoyé par Brevo depuis l’adresse OLDA, avec un lien pour ne plus en recevoir. Les clients et les désinscrits ne reçoivent rien.'));
      bloc.append(el('p', 'bc-texte', n > vue.quota
        ? 'Aujourd’hui ' + vue.quota + ' au plus (la limite gratuite du jour) : les ' + (n - vue.quota) + ' suivantes avec « Continuer » sur l’envoi, le lendemain.'
        : 'Ouvertures, rebonds et désinscriptions s’affichent ensuite sur l’envoi, mis à jour chaque heure.'));
      frag.append(bloc);
      bouton.textContent = n ? 'Écrire aux ' + Math.min(n, vue.quota) + ' entreprises' : 'Personne à qui écrire';
      bouton.disabled = !n || !vue.brevo || P.envoi;
    }
    if (P.envoi) bouton.textContent = 'Envoi en cours…';
    boite.replaceChildren(frag);
  }

  async function agirProspection() {
    const P = etat.prospection, vue = P?.vue;
    if (!vue?.activites || P.envoi) return;
    const g = groupeChoisi();
    let chemin, corps, n;
    if (g) {
      n = Math.min(g.restants, vue.quota);
      chemin = '/prospection/groupes/' + g.groupe + '/suite'; corps = undefined;
    } else {
      // Objet et message dans la fenêtre de l'action finale ; le métier se change encore là.
      const choix = [{ activite: null, n: joignables(null) }, ...vue.activites.map((a) => ({ activite: a.activite, n: a.joignables }))].filter((x) => x.n);
      const libelle = (x) => (x.activite || TOUTES) + ' (' + x.n + ')';
      const actuel = choix.find((x) => x.activite === P.activite) || choix[0];
      if (!actuel) return;
      const v = await oldaMessages.demander({
        titre: 'Écrire aux entreprises',
        texte: 'Chaque entreprise reçoit son propre e-mail, avec un lien pour ne plus en recevoir.',
        champs: [
          { nom: 'qui', label: 'À qui', type: 'choix', options: choix.map(libelle), valeur: libelle(actuel) },
          { nom: 'sujet', label: 'Objet', type: 'texte', placeholder: 'ex. Vos t-shirts et enseignes faits à Saint-Martin' },
          { nom: 'texte', label: 'Message', type: 'zone', lignes: 10, placeholder: 'Bonjour,\n\n…\n\nLoïc, OLDA' },
        ],
        ok: 'Envoyer',
      });
      if (!v) return;
      const x = choix.find((c) => libelle(c) === v.qui) || actuel;
      if (v.texte.length < 10) { oldaMessages.toast('Le message est trop court.', { erreur: true }); return; }
      P.activite = x.activite;
      n = Math.min(x.n, vue.quota);
      chemin = '/prospection/envois'; corps = JSON.stringify({ activite: x.activite, sujet: v.sujet, texte: v.texte });
    }
    P.envoi = true;
    resultat('Envoi à ' + nb(n, 'entreprise', 'entreprises') + ' en cours.');
    rendreFiche();
    try {
      const r = await api(chemin, { method: 'POST', body: corps });
      if (etat.prospection) etat.prospection.groupe = r?.groupe || null;
      resultat(r?.etat === 'preparation'
        ? 'Prêt chez Brevo : l’e-mail part dans quelques minutes à ' + nb(r.attente || n, 'entreprise', 'entreprises') + '.'
        : 'Envoyé à ' + nb(g ? n : r?.envoyes || n, 'entreprise', 'entreprises') + '.');
    } catch (err) {
      resultat('Pas envoyé.');
      oldaMessages.toast(err.message, { erreur: true });
    } finally {
      if (etat.prospection) { etat.prospection.envoi = false; await lireProspection(); }
    }
  }

  // Un client choisi : la liste suit le client (la recherche le trouve dans n'importe laquelle), et SON DERNIER PROJET
  // S'OUVRE (17/12/2026) : son BAT est en haut de la fiche sans un clic de plus.
  function choisirClient(id) {
    etat.prospection = null;
    etat.client = id;
    if (id) etat.cat = catDe(id);
    etat.choisi = id ? premierProjet() : null;
    garderAdresse();
    tout();
    if (id) {
      lireFiche(id);
      lireDossiersDe(id);
    }
  }
  // Le premier projet du centre, tous filtres appliqués (la recherche, le secteur) : le plus récent du client choisi.
  const premierProjet = () => { const [e] = L.ordreProjets(projets(), { client: etat.client, ordreClients: ordreIds }); return e ? cle(e) : null; };
  // L'ordre de la colonne de gauche : la liste d'abord (Pro, One Shot, À classer : une recherche les montre toutes), puis le tri.
  const rangListe = (c) => CATS.findIndex((k) => k.id === (c?.cat || ''));
  const ordreIds = (a, b) => { const ca = etat.parId.get(a), cb = etat.parId.get(b); return rangListe(ca) - rangListe(cb) || ordreClients(ca, cb); };

  // ------------------------------------------------------------ AU CENTRE : SECTEURS ET PROJETS
  function rendreSecteurs() {
    const liste = projets({ sansSecteur: true });
    const n = (id) => liste.filter((e) => e.secteur === id).length;
    const frag = document.createDocumentFragment();
    for (const s of [{ id: '', nom: 'Tous' }, ...SECTEURS]) {
      const b = el('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(etat.secteur === s.id));
      b.append(el('span', '', s.nom), el('span', 'bc-compte', String(s.id ? n(s.id) : liste.length)));
      b.onclick = () => { etat.secteur = s.id; garderAdresse(); tout(); };
      frag.append(b);
    }
    $('#bc-secteurs').replaceChildren(frag);
  }

  function rendreProjets() {
    $('.bc-filtres').hidden = !!etat.prospection;
    if (etat.prospection) { etat.ordreProjets = []; rendreProspection(); return; }
    // L'ordre affiché, celui des flèches : groupés par client dans l'ordre de gauche, le plus récent d'abord (logique.js).
    const liste = L.ordreProjets(projets(), { client: etat.client, ordreClients: ordreIds });
    etat.ordreProjets = liste.map(cle);
    const c = etat.parId.get(etat.client);
    $('#bc-t-projets').textContent = c ? nomClient(c) : parListe() ? nomCat(etat.cat).titre : 'Tous les clients';
    const resume = [liste.length + (liste.length > 1 ? ' projets' : ' projet')];
    if (etat.secteur) resume.push(nomSecteur(etat.secteur));
    if (avecPrix(liste)) resume.push(euros(somme(liste)));
    $('#bc-resume').textContent = resume.join(' · ');
    const boite = $('#bc-projets');
    if (!liste.length) { boite.replaceChildren(vide(etat.q || etat.secteur ? 'Aucun projet ne répond. Effacez la recherche ou choisissez « Tous ».' : 'Ce client n’a pas encore de projet.')); return; }
    const frag = document.createDocumentFragment();
    if (c) {
      const ul = el('div', 'olda-liste');
      for (const e of liste) ul.append(ligne(e));
      frag.append(ul);
    } else {
      // Tous les clients : groupés par client (dans l'ordre de la liste à gauche), le plus récent d'abord dans chacun —
      // l'ordre de `liste` (logique.js) : les projets d'un même client se suivent.
      const groupes = new Map();
      for (const e of liste) { if (!groupes.has(e.c)) groupes.set(e.c, []); groupes.get(e.c).push(e); }
      for (const [id, g] of groupes) {
        const t = el('h2', 'olda-intertitre bc-groupe');
        const b = el('button', 'bc-groupe__nom', nomClient(etat.parId.get(id)));
        b.type = 'button'; b.title = 'Voir seulement ce client';
        b.onclick = () => choisirClient(id);
        t.append(b);
        if (avecPrix(g)) t.append(el('span', 'bc-groupe__total', euros(somme(g))));
        const ul = el('div', 'olda-liste');
        for (const e of g) ul.append(ligne(e));
        frag.append(t, ul);
      }
    }
    boite.replaceChildren(frag);
  }

  function ligne(e) {
    const b = el('button', 'olda-ligne bc-ligne');
    b.type = 'button'; b.dataset.cle = cle(e);
    if (etat.choisi === cle(e)) b.setAttribute('aria-current', 'true');
    const texte = el('span', 'bc-ligne__texte');
    texte.append(el('span', 'olda-ligne__nom', nomProjet(e)));
    const detail = [TYPES[e.type] || 'Projet', e.numero && 'n° ' + e.numero, APPS[e.source] || e.source, date(e.maj)].filter(Boolean).join(' · ');
    texte.append(el('span', 'olda-ligne__note', detail));
    const fin = el('span', 'olda-ligne__fin');
    fin.append(el('span', 'olda-pastille bc-secteur', nomSecteur(e.secteur)));
    if (ETATS[e.etat]) fin.append(pastilleEtat(e.etat));
    fin.append(el('span', 'bc-prix' + (typeof e.prix === 'number' ? '' : ' bc-prix--vide'), typeof e.prix === 'number' ? euros(e.prix) : 'Sans prix'));
    b.append(texte, fin);
    // Le dossier se lit dès que le pointeur (ou le clavier) arrive sur la ligne : au clic, les bulles sont déjà là.
    b.onpointerenter = b.onfocus = () => lireDossier(e);
    b.onclick = () => choisirProjet(cle(e));
    b.ondblclick = () => { if (e.url) window.open(e.url, '_blank', 'noopener'); };
    // Le projet déjà choisi : Espace ou Entrée montre son BAT en grand (comme le coup d'œil du Finder).
    b.onkeydown = (ev) => {
      if ((ev.key === ' ' || ev.key === 'Enter') && etat.choisi === cle(e) && !ev.repeat) { ev.preventDefault(); ouvrirGrand(); }
    };
    return b;
  }
  const ligneDe = (k) => (k ? document.querySelector(`#bc-projets .bc-ligne[data-cle="${CSS.escape(k)}"]`) : null);

  // UN PROJET CHOISI (17/12/2026) : la ligne s'allume sur place (la liste n'est pas redessinée : le focus et le défilement
  // restent), la fiche à droite le suit, avec son BAT en haut.
  function choisirProjet(k, { defiler = false, focus = false } = {}) {
    const p = etat.elements.find((e) => cle(e) === k);
    if (!p) return;
    etat.choisi = k;
    lireDossier(p);
    for (const b of document.querySelectorAll('#bc-projets .bc-ligne')) {
      if (b.dataset.cle === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
    const b = ligneDe(k);
    if (b && defiler) b.scrollIntoView({ block: 'nearest' });
    if (b && focus) b.focus({ preventScroll: true });
    rendreFiche();
    lireFiche(p.c);
  }
  // ↑ ↓ (dans la recherche, sur une ligne ou nulle part) et ← → dans le BAT en grand : le projet d'à côté, dans l'ordre affiché.
  function bouger(sens, { focus = false } = {}) {
    if (etat.selection || etat.prospection) return;
    const k = L.voisin(etat.ordreProjets, etat.choisi, sens);
    if (k && k !== etat.choisi) choisirProjet(k, { defiler: true, focus });
  }
  function pastilleEtat(id) {
    const [nom, ton] = ETATS[id];
    return el('span', 'olda-pastille' + (ton ? ' olda-pastille--' + ton : ''), nom);
  }
  function vide(texte) {
    const d = el('div', 'olda-cote__vide bc-vide');
    d.append(el('span', 'olda-i olda-i--chercher'), el('span', '', texte));
    d.firstChild.setAttribute('aria-hidden', 'true');
    return d;
  }

  // ------------------------------------------------------------ À DROITE : LA FICHE
  const projetChoisi = () => etat.elements.find((e) => cle(e) === etat.choisi) || null;
  const clientFiche = () => etat.parId.get(projetChoisi()?.c || etat.client) || null;

  // La fiche se relit à chaque ouverture (la réponse d'un client arrive sans recharger la page) ; la dernière lue reste à
  // l'écran pendant ce temps. Une seule lecture à la fois par client.
  const enLecture = new Map();
  function lireFiche(id) {
    if (enLecture.has(id)) return enLecture.get(id);
    const lecture = api('/clients/' + id).then((f) => {
      etat.fiches.set(id, f);
      if (clientFiche()?.id === id) rendreFiche();
    }, () => { /* la fiche reste celle de l'index (sans notes) : rien à dire de plus */ }).finally(() => enLecture.delete(id));
    enLecture.set(id, lecture);
    return lecture;
  }

  function rendreFiche() {
    $('#bc-selection').textContent = etat.selection ? 'Fermer' : 'Sélectionner';
    $('#bc-selection').setAttribute('aria-pressed', String(!!etat.selection));
    $('#bc-modifier').textContent = etat.selection ? 'Terminer' : 'Modifier';
    $('#bc-prospection').textContent = etat.prospection ? 'Fermer' : 'Prospection';
    $('#bc-prospection').setAttribute('aria-pressed', String(!!etat.prospection));
    if (etat.selection) { montrerApercu(null); $('#bc-modifier').disabled = false; rendreSelection(); return; }
    if (etat.prospection) { montrerApercu(null); ficheProspection(); return; }
    const c = clientFiche(), p = projetChoisi(), boite = $('#bc-fiche');
    $('#bc-modifier').disabled = !c;
    if (!c) {
      montrerApercu(null);
      $('#bc-t-fiche').textContent = 'Fiche';
      $('#bc-n-fiche').textContent = '';
      boite.replaceChildren(vide('Choisissez un client à gauche, ou un projet au centre.'));
      return;
    }
    const tous = etat.elements.filter((e) => e.c === c.id);
    $('#bc-t-fiche').textContent = nomClient(c);
    $('#bc-n-fiche').textContent = [nomCat(c.cat || '').nom, tous.length + (tous.length > 1 ? ' projets' : ' projet'), avecPrix(tous) && euros(somme(tous))].filter(Boolean).join(' · ');
    const f = etat.fiches.get(c.id) || {};
    const tel = f.telephone || c.tel || '';
    const frag = document.createDocumentFragment();

    // LE PROJET CHOISI, SOUS SON BAT (17/12/2026) : son nom, son statut et son secteur, le détail sur une ligne (type, numéro,
    // appli, prix, date), puis son récap (BAT · Devis · Lien…) et ses liens. Le BAT lui-même est au-dessus (montrerApercu).
    montrerApercu(p);
    const bloc = el('section', 'bc-bloc');
    if (p) {
      const tete = el('div', 'bc-projet-tete');
      const pastilles = el('span', 'bc-projet-tete__pastilles');
      if (ETATS[p.etat]) pastilles.append(pastilleEtat(p.etat));
      pastilles.append(el('span', 'olda-pastille bc-secteur', nomSecteur(p.secteur)));
      tete.append(el('p', 'bc-projet', nomProjet(p)), pastilles);
      bloc.append(tete);
      bloc.append(el('p', 'bc-texte', [TYPES[p.type] || 'Projet', p.numero && 'n° ' + p.numero, APPS[p.source] || p.source,
        typeof p.prix === 'number' ? euros(p.prix) : 'pas encore de prix', date(p.maj)].filter(Boolean).join(' · ')));
      if (p.reference && p.source !== 'bat') bloc.append(rangee('Référence', p.reference));
      bloc.append(p.source === 'bat' ? bulles(p) : recapBase(p));
      const liens = el('div', 'bc-liens');
      if (p.url) liens.append(lien(p, 'Ouvrir dans ' + (APPS[p.source] || 'son app')));
      const titre = plat(p.titre), numero = p.numero;
      const pieces = tous.filter((e) => e !== p && e.url && ((titre && plat(e.titre) === titre) || (numero && e.numero === numero))).slice(0, 3);
      for (const e of pieces) liens.append(lien(e, (TYPES[e.type] || 'Pièce') + ' · ' + (APPS[e.source] || e.source)));
      if (liens.childElementCount) bloc.append(liens);
    } else {
      bloc.append(el('h3', 'olda-intertitre', 'Projet'));
      bloc.append(el('p', 'bc-muet', tous.length ? 'Choisissez un projet au centre : son BAT s’affiche ici.' : 'Ce client n’a pas encore de projet.'));
    }
    frag.append(bloc);

    // Le contact : téléphone (0690123456) et WhatsApp en direct, puis les notes.
    const contact = el('section', 'bc-bloc');
    contact.append(el('h3', 'olda-intertitre', 'Contact'));
    const lt = el('div', 'bc-tel');
    lt.append(el('span', 'bc-tel__num' + (tel ? '' : ' bc-muet'), tel || 'Pas de téléphone'));
    const wa = window.oldaTelephone?.whatsapp(tel) || '';
    if (wa) {
      const a = el('a', 'olda-btn olda-btn--secondaire olda-btn--compact', 'WhatsApp');
      a.href = wa; a.target = '_blank'; a.rel = 'noopener';
      lt.append(a);
    }
    contact.append(lt);
    if (c.societe && plat(c.societe) !== plat(c.nom)) contact.append(rangee('Société', c.societe));
    if (c.code) contact.append(rangee('Code', c.code));
    // Les notes : seulement s'il y en a (une ligne « Aucune note » prenait la place du BAT).
    if (f.notes) contact.append(el('p', 'bc-notes', f.notes));
    frag.append(contact);
    frag.append(remarques(c, p, f));
    // Supprimer, isolé en bas de la fiche (un lien rouge, pas un bouton plein : l'action de l'écran reste Modifier).
    const suppr = el('button', 'olda-btn olda-btn--texte olda-btn--danger bc-supprimer', 'Supprimer ce client');
    suppr.type = 'button';
    suppr.onclick = () => supprimerClient(c);
    frag.append(suppr);
    boite.replaceChildren(frag);
    if (grand.dlg.open) majGrand();
  }

  // ------------------------------------------------------------ SUPPRIMER UN CLIENT (07/12/2026)
  // Charlie : « dans cette base je dois pouvoir supprimer les clients si je le souhaite ». Partout : ses projets dans BAT
  // Studio, Trotec Maker et Tarif Laser, puis sa fiche (sinon la synchro la referait). Un BAT validé reste caché chez
  // Trotec Maker (la preuve de l'accord). UI optimiste : il disparaît tout de suite, revient si une app ne répond pas.
  async function supprimerClient(c) {
    const siens = etat.elements.filter((e) => e.c === c.id);
    const apps = [...new Set(siens.map((e) => APPS[e.source] || e.source))];
    const ok = await oldaMessages.confirmer({
      titre: 'Supprimer ' + nomClient(c) + ' ?',
      texte: siens.length
        ? 'Ses ' + (siens.length > 1 ? siens.length + ' projets' : 'projet') + ' partent aussi, dans ' + apps.join(', ') + '. Ça ne se rattrape pas.'
        : 'Sa fiche part de la base. Ça ne se rattrape pas.',
      ok: 'Supprimer', danger: true,
    });
    if (!ok) return;
    const avant = { clients: etat.clients, elements: etat.elements, client: etat.client, choisi: etat.choisi };
    etat.supprimes.add(c.id);
    etat.clients = etat.clients.filter((x) => x.id !== c.id);
    etat.parId.delete(c.id);
    etat.elements = etat.elements.filter((e) => e.c !== c.id);
    if (etat.client === c.id) etat.client = '';
    if (siens.some((e) => cle(e) === etat.choisi)) etat.choisi = null;
    garderAdresse();
    tout();
    resultat(nomClient(c) + ' supprimé.');
    try {
      await api('/clients/' + c.id + '?partout=1', { method: 'DELETE' });
    } catch (err) {
      etat.supprimes.delete(c.id);
      Object.assign(etat, avant);
      etat.parId.set(c.id, c);
      garderAdresse();
      tout();
      resultat(nomClient(c) + ' pas supprimé.');
      oldaMessages.toast(err.message, { erreur: true });
    }
  }
  // ------------------------------------------------------------ LES REMARQUES DU CLIENT
  // Charlie (07/12/2026) : « les commentaires doivent arriver dans ma base clients : Blue Martini a répondu à un BAT, le
  // commentaire doit apparaître directement ». Ce que le client écrit en répondant (BAT, devis), gardé dans sa fiche de la
  // base commune (olda-base, remarques). Un projet choisi : les siennes ; sinon toutes celles du client. Les deux plus
  // récentes en entier (la colonne ne défile pas, aucun texte coupé), le nombre des autres dessous.
  const TONS = { modif: ['À modifier', 'warn'], question: ['Question', 'warn'], valide: ['Validé', 'ok'], refus: ['Refusé', 'danger'] };
  function remarques(c, p, f) {
    const bloc = el('section', 'bc-bloc');
    bloc.append(el('h3', 'olda-intertitre', 'Remarques du client'));
    if (!etat.fiches.has(c.id)) { bloc.append(el('p', 'bc-muet bc-notes', 'Chargement')); return bloc; }
    const toutes = (f.remarques || []).filter((x) => !p || (x.source === p.source && x.ref === p.ref));
    if (!toutes.length) { bloc.append(el('p', 'bc-muet bc-notes', p ? 'Aucune remarque sur ce projet.' : 'Aucune remarque.')); return bloc; }
    for (const x of toutes.slice(0, 2)) bloc.append(remarque(x, !p));
    if (toutes.length > 2) bloc.append(el('p', 'bc-muet bc-notes', '+ ' + (toutes.length - 2) + (toutes.length - 2 > 1 ? ' plus anciennes' : ' plus ancienne')));
    return bloc;
  }
  function remarque(x, avecProjet) {
    const [mot, ton] = TONS[x.ton] || ['Remarque', ''];
    const b = el('article', 'bc-remarque' + (ton ? ' bc-remarque--' + ton : ''));
    const tete = el('p', 'bc-remarque__tete');
    tete.append(el('span', 'olda-pastille' + (ton ? ' olda-pastille--' + ton : ''), mot));
    const quoi = [avecProjet && x.projet && String(x.projet).toLocaleLowerCase('fr-FR'), ({ bat: 'BAT', laser: 'BAT Trotec', devis: 'Devis' }[x.source] || APPS[x.source] || '') + (x.version ? ' v' + x.version : ''), date(x.le)];
    tete.append(el('span', 'bc-remarque__quoi', quoi.filter(Boolean).join(' · ')));
    b.append(tete, el('p', 'bc-remarque__texte', x.texte));
    return b;
  }

  // ------------------------------------------------------------ LES BULLES DU PROJET (BAT Studio)
  // Charlie (07/12/2026) : « un client enregistré par le BAT dans la base client : instantanément et par projet, accès à
  // toutes les bulles — devis, BAT, liens… ». Le dossier d'un projet BAT Studio se lit par le relais /olda-bat/ (la même
  // session que le Dashboard) : le projet (versions, logos), le lien client du BAT (/api/liens), le devis du BAT et son lien
  // (bat/<id>/devis/…). Lu au survol de la ligne, gardé en mémoire : rouvrir un projet ne recharge rien.
  // GARDÉ SUR LE POSTE (17/12/2026) : le dossier lu une fois (l'adresse du BAT, du devis, les liens, les logos) est gardé
  // (localStorage, logique.js) : la fois suivante, le BAT s'affiche tout de suite, et le dossier se relit une fois derrière
  // (un lien envoyé, une version de plus) sans rien faire clignoter.
  const BAT = '/olda-bat/api';
  const gardes = L.lireDossiers(localStorage);   // ref → { d: le dossier, le: quand il a été lu }
  const dossiers = new Map([...gardes].map(([ref, v]) => [ref, v.d]));   // ref → { charge } | { erreur } | { absent } | le dossier
  const relus = new Set();   // les dossiers relus depuis l'ouverture de la page (une fois chacun suffit)
  let aGarder = 0;
  const garderDossiers = () => { clearTimeout(aGarder); aGarder = setTimeout(() => L.garderDossiers(localStorage, gardes), 800); };
  const donnee = (rel) => BAT + '/data/' + rel.split('/').map(encodeURIComponent).join('/');
  const IMAGE = /^(png|jpe?g|webp|gif)$/i;
  async function lireJson(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('BAT Studio ne répond pas (' + r.status + ').');
    return r.json();
  }
  function lireDossiersDe(id) {
    etat.elements.filter((e) => e.c === id && e.source === 'bat')
      .sort((a, b) => String(b.maj || '').localeCompare(String(a.maj || ''))).slice(0, 6).forEach(lireDossier);
  }
  function lireDossier(e) {
    if (e?.source !== 'bat' || !/^[\w-]{1,100}$/.test(e.ref) || relus.has(e.ref)) return;
    relus.add(e.ref);
    if (!dossiers.has(e.ref)) dossiers.set(e.ref, { charge: true });
    const choisi = () => projetChoisi()?.ref === e.ref && projetChoisi()?.source === 'bat';
    const fin = (d) => {
      dossiers.set(e.ref, d); gardes.set(e.ref, { d, le: Date.now() }); garderDossiers();
      if (choisi()) rendreFiche();
    };
    // BAT Studio ne répond pas : le dossier gardé sur le poste reste à l'écran ; sans lui, on le dit. Un prochain survol réessaie.
    const rate = () => {
      relus.delete(e.ref);
      if (!dossiers.get(e.ref) || dossiers.get(e.ref).charge) { dossiers.set(e.ref, { erreur: true }); if (choisi()) rendreFiche(); }
    };
    chargerDossier(e.ref).then(fin, rate);
  }
  async function chargerDossier(id) {
    const [p, liens, lienDevis] = await Promise.all([
      lireJson(donnee(`projects/${id}.json`)),
      lireJson(`${BAT}/liens?projets=${id}`).catch(() => null),
      lireJson(donnee(`bat/${id}/devis/lien.json`)).catch(() => null),
    ]);
    if (!p) return { absent: true };
    const versions = (Array.isArray(p.versions) ? p.versions : []).filter((v) => v?.file && !/[\\/]/.test(v.file));
    const der = versions[versions.length - 1] || null;
    // Le devis : celui du lien envoyé, sinon celui de la dernière version du BAT (s'il a été fait).
    const nDevis = Number(lienDevis?.version) || Number(der?.version) || 0;
    const devis = nDevis ? await lireJson(donnee(`bat/${id}/devis/v${nDevis}.json`)).catch(() => null) : null;
    const logos = new Map();
    const articles = Array.isArray(der?.snapshot?.articles) ? der.snapshot.articles : Array.isArray(p.articles) ? p.articles : [];
    for (const a of articles) for (const f of Object.values(a?.faces || {})) {
      if (f?.included === false) continue;
      for (const l of f?.logos || []) {
        if (!l?.logoFile || logos.has(l.logoFile) || !/^[\w-]{1,80}$/.test(l.logoFile)) continue;
        const type = /^[a-z0-9]{2,5}$/i.test(l.logoType || '') ? l.logoType : 'pdf';
        logos.set(l.logoFile, { nom: l.design || l.name || 'Logo', url: donnee(`logos/${l.logoFile}.${type}`), image: IMAGE.test(type) });
      }
    }
    const lien = liens?.liens?.find((x) => x.projetId === id) || null;
    const lienSur = (u) => (/^https?:\/\/[^\s]+$/.test(String(u || '')) ? String(u) : '');
    return {
      bat: der ? { version: der.version, url: donnee(`bat/${id}/${der.file}`) } : null,
      lienBat: lienSur(lien?.lien) ? { url: lien.lien, version: lien.version } : null,
      devis: devis ? { version: nDevis, url: donnee(`bat/${id}/devis/v${nDevis}.pdf`), numero: devis.numero, total: devis.total } : null,
      lienDevis: lienSur(lienDevis?.lien) ? { url: lienDevis.lien } : null,
      logos: [...logos.values()],
    };
  }

  // LE RÉCAP DE LA CHARTE (m-recap d'olda-composants.css, comme BAT Studio et Devis textile) : quatre tuiles, toujours à la
  // même place et dans le même ordre — BAT · Devis · Lien (le lien client du BAT) · Lien devis. Verte = fait (validé),
  // ambre = attend le client, pointillée = pas encore là. Un clic montre (le PDF) ou copie (le lien), jamais ne crée.
  // Puis les logos en vignettes.
  function bulles(p) {
    const d = dossiers.get(p.ref) || { charge: true };
    const boite = el('div', 'bc-pieces');
    const grille = el('div', 'm-recap');
    grille.setAttribute('role', 'group'); grille.setAttribute('aria-label', 'Récap : BAT, devis, lien client, lien du devis');
    const att = d.charge ? '…' : 'pas encore';
    const valide = p.etat === 'valide', modif = p.etat === 'modif';
    grille.append(
      // Le BAT : en grand, dans l'appli (17/12/2026) ; un nouvel onglet reste dans sa fenêtre.
      tuile('bat', 'BAT', d.bat ? 'v' + d.bat.version : att, { agir: d.bat && ouvrirGrand, ton: d.bat && (valide ? 'ok' : modif ? 'attente' : ''), titre: 'Voir le BAT en grand' + (valide ? ' (validé)' : modif ? ' (à modifier)' : '') }),
      tuile('devis', 'Devis', d.devis ? (typeof d.devis.total === 'number' ? EUROS_RONDS.format(d.devis.total) : 'PDF') : att, { ouvrir: d.devis?.url, titre: 'Voir le devis' + (d.devis?.numero ? ' n° ' + d.devis.numero : '') + (typeof d.devis?.total === 'number' ? ' · ' + euros(d.devis.total) : '') + ' (PDF)' }),
      tuile('lien', 'Lien', d.lienBat ? (valide ? 'validé' : modif ? 'remarque' : 'envoyé') : d.charge ? att : 'à envoyer', { copier: d.lienBat?.url, ton: d.lienBat && (valide ? 'ok' : 'attente'), titre: 'Copier le lien de validation du BAT' }),
      tuile('lien', 'Lien devis', d.lienDevis ? 'copier' : d.charge ? att : 'à envoyer', { copier: d.lienDevis?.url, titre: 'Copier le lien du devis' }),
    );
    boite.append(grille);
    if (d.erreur) boite.append(el('p', 'bc-muet bc-pieces__note', 'BAT Studio ne répond pas : ouvrez le projet dans BAT Studio.'));
    else if (d.absent) boite.append(el('p', 'bc-muet bc-pieces__note', 'Ce projet n’est plus dans BAT Studio.'));
    else if (d.logos?.length) {
      const rang = el('div', 'bc-logos');
      const MAX = 6;
      for (const l of d.logos.slice(0, MAX)) {
        const a = el('a', 'bc-logo');
        a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
        a.title = l.nom; a.setAttribute('aria-label', 'Logo ' + l.nom);
        if (l.image) { const im = el('img'); im.src = l.url; im.alt = ''; im.width = 40; im.height = 40; im.loading = 'lazy'; im.decoding = 'async'; a.append(im); }
        else a.append(el('span', '', 'PDF'));
        rang.append(a);
      }
      if (d.logos.length > MAX && p.url) {
        const plus = el('a', 'bc-logo', '+' + (d.logos.length - MAX));
        plus.href = p.url; plus.target = '_blank'; plus.rel = 'noopener'; plus.title = 'Tous les logos dans BAT Studio';
        rang.append(plus);
      }
      boite.append(rang);
    }
    return boite;
  }
  // ------------------------------------------------------------ LES FICHIERS D'UN PROJET (la base commune)
  // Charlie (07/12/2026) : « dans le projet doivent apparaître le PDF, le lien client et les fichiers de découpe : tout ce
  // dont j'ai besoin pour chaque projet s'y trouve ». Les apps (Trotec Maker…) envoient chaque fichier fait pour un client
  // dans la base commune (olda-base, element_fichiers) ; le lien client est le champ `lien` de l'élément. Le même récap
  // que BAT Studio — BAT · Découpe · Devis · Lien —, puis tous les fichiers, chacun s'ouvre (un PDF dans un onglet).
  const fichiersDe = new Map();   // source|ref → { charge } | { erreur } | [fichiers]
  const GENRES = { bat: 'BAT', production: 'Découpe', devis: 'Devis', fichier: 'Fichier' };
  const ORDRE = ['bat', 'production', 'devis', 'fichier'];
  const urlFichier = (f) => '/base/fichiers/' + f.id;
  function lireFichiers(p) {
    const k = cle(p);
    if (fichiersDe.has(k) && !fichiersDe.get(k).erreur) return;
    fichiersDe.set(k, { charge: true });
    const fin = (v) => { fichiersDe.set(k, v); if (projetChoisi() && cle(projetChoisi()) === k) rendreFiche(); };
    api('/elements/' + p.source + '/' + encodeURIComponent(p.ref) + '/fichiers')
      .then((d) => fin((d.fichiers || []).slice().sort((a, b) => ORDRE.indexOf(a.genre) - ORDRE.indexOf(b.genre) || a.nom.localeCompare(b.nom, 'fr', { numeric: true }))),
        () => fin({ erreur: true }));
  }
  function recapBase(p) {
    lireFichiers(p);
    const v = fichiersDe.get(cle(p)) || { charge: true };
    const liste = Array.isArray(v) ? v : [];
    const att = v.charge ? '…' : 'pas encore';
    const de = (g) => liste.filter((f) => f.genre === g);
    const [bat] = de('bat'), dec = de('production'), [dv] = de('devis');
    const valide = p.etat === 'valide', modif = p.etat === 'modif';
    const boite = el('div', 'bc-pieces');
    const grille = el('div', 'm-recap');
    grille.setAttribute('role', 'group'); grille.setAttribute('aria-label', 'Récap : BAT, découpe, devis, lien client');
    grille.append(
      tuile('bat', 'BAT', bat ? 'PDF' : att, { agir: bat && ouvrirGrand, ton: bat && (valide ? 'ok' : modif ? 'attente' : ''), titre: bat ? 'Voir le BAT en grand : ' + bat.nom : 'Pas encore de BAT en PDF' }),
      tuile('telecharger', 'Découpe', dec.length ? dec.length + (dec.length > 1 ? ' fichiers' : ' fichier') : att, { ouvrir: dec[0] && urlFichier(dec[0]), titre: dec.length ? 'Ouvrir ' + dec[0].nom + (dec.length > 1 ? ' (tous sont listés dessous)' : '') : 'Pas encore de fichier de découpe' }),
      tuile('devis', 'Devis', dv ? 'PDF' : att, { ouvrir: dv && urlFichier(dv), titre: dv ? 'Voir le devis : ' + dv.nom : 'Pas encore de devis' }),
      tuile('lien', 'Lien', p.lien ? (valide ? 'validé' : modif ? 'remarque' : 'copier') : 'à envoyer', { copier: p.lien, ton: p.lien && (valide ? 'ok' : 'attente'), titre: p.lien ? 'Copier le lien client : ' + p.lien : 'Pas encore de lien client' }),
    );
    boite.append(grille);
    if (p.lien) {
      const a = el('a', 'olda-btn olda-btn--doux olda-btn--compact bc-lien');
      a.href = p.lien; a.target = '_blank'; a.rel = 'noopener';
      a.append(el('span', 'olda-i olda-i--lien'), el('span', '', 'Ouvrir la page du client'));
      a.firstChild.setAttribute('aria-hidden', 'true');
      boite.append(a);
    }
    if (v.erreur) boite.append(el('p', 'bc-muet bc-pieces__note', 'Les fichiers ne se lisent pas : rechargez la page dans un instant.'));
    else {
      // La colonne ne défile pas : une rangée par genre, un bouton numéroté par fichier (planche 1, 2, 3… dans l'ordre des
      // noms), le nom entier et la taille pour le lecteur d'écran et au survol. Le BAT et le devis sont déjà dans le récap :
      // leur rangée ne vient que s'il y en a plusieurs ; la découpe et les autres fichiers, toujours.
      for (const g of ORDRE) {
        const l = liste.filter((f) => f.genre === g);
        if (!l.length || ((g === 'bat' || g === 'devis') && l.length < 2)) continue;
        const r = el('div', 'bc-fichiers');
        r.setAttribute('role', 'group'); r.setAttribute('aria-label', GENRES[g]);
        r.append(el('span', 'bc-fichiers__genre', GENRES[g]));
        l.slice(0, 12).forEach((f, i) => {
          const a = el('a', 'bc-fichier', String(i + 1));
          a.href = urlFichier(f); a.target = '_blank'; a.rel = 'noopener';
          a.title = f.nom + ' · ' + taille(f.taille);
          a.setAttribute('aria-label', 'Ouvrir ' + f.nom);
          r.append(a);
        });
        if (l.length > 12) r.append(el('span', 'bc-fichiers__genre', '+' + (l.length - 12)));
        boite.append(r);
      }
    }
    return boite;
  }
  const taille = (o) => (o >= 1e6 ? (o / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo' : Math.max(1, Math.round(o / 1e3)) + ' Ko');

  // Une tuile du récap : <a> qui montre (ouvrir), <button> qui montre ici (agir : le BAT en grand) ou qui copie (copier),
  // ou <button disabled> (pointillée).
  function tuile(icone, nom, mot, { ouvrir, agir, copier, ton, titre }) {
    const t = el(ouvrir ? 'a' : 'button', 'm-recap__piece' + (ton ? ' m-recap__piece--' + ton : ''));
    const ic = el('span', 'olda-i olda-i--' + icone);
    ic.setAttribute('aria-hidden', 'true');
    t.append(ic, el('span', 'm-recap__nom', nom), el('span', 'm-recap__etat', mot));
    t.title = titre;
    if (ouvrir) { t.href = ouvrir; t.target = '_blank'; t.rel = 'noopener'; return t; }
    t.type = 'button';
    if (agir) { t.onclick = () => agir(); return t; }
    if (!copier) { t.disabled = true; return t; }
    t.onclick = async () => {
      try { await navigator.clipboard.writeText(copier); oldaMessages?.toast(nom + ' copié.'); }
      catch (_) { oldaMessages?.toast('Copie impossible : le presse-papiers est refusé.', { erreur: true }); }
    };
    return t;
  }

  function rangee(nom, valeur) {
    const d = el('div', 'bc-rangee');
    d.append(el('span', 'bc-rangee__nom', nom), el('span', 'bc-rangee__val', valeur));
    return d;
  }
  function lien(e, texte) {
    const a = el('a', 'olda-btn olda-btn--doux olda-btn--compact bc-lien');
    a.href = e.url; a.target = '_blank'; a.rel = 'noopener';
    a.append(el('span', 'olda-i olda-i--lien'), el('span', '', texte));
    a.firstChild.setAttribute('aria-hidden', 'true');
    return a;
  }

  // ------------------------------------------------------------ LE BAT : EN HAUT DE LA FICHE, ET EN GRAND (17/12/2026)
  // Charlie : « si on a besoin de voir le BAT d'un client, ça doit être ultra rapide ». Le BAT du projet choisi : pour BAT
  // Studio, la dernière version de son dossier ; pour les autres applis (Trotec Maker…), le PDF « BAT » de ses fichiers dans
  // la base commune. → { url, version } | { charge: true } (il arrive) | null (pas de BAT).
  // Les fichiers d'une autre appli en route : l'aperçu attend de savoir (la plupart n'ont pas de BAT : pas de squelette pour
  // rien) ; le grand, ouvert exprès, attend avec son squelette (`attendre`).
  function batDe(p, { attendre = false } = {}) {
    if (!p) return null;
    if (p.source === 'bat') {
      const d = dossiers.get(p.ref);
      if (!d || d.charge) return p.etat === 'brouillon' && !attendre ? null : { charge: true };
      return d.bat ? { url: d.bat.url, version: d.bat.version } : null;
    }
    const v = fichiersDe.get(cle(p));
    if (!Array.isArray(v)) return attendre && (!v || v.charge) ? { charge: true } : null;
    const f = v.find((x) => x.genre === 'bat');
    return f ? { url: urlFichier(f), version: null } : null;
  }
  const motBat = (p, b) => ['BAT' + (b?.version ? ' v' + b.version : ''), ETATS[p.etat]?.[0].toLocaleLowerCase('fr-FR')].filter(Boolean).join(' · ');

  // Un cadre (l'aperçu, le grand) : il change d'adresse seulement quand le BAT change. L'aperçu attend que les flèches se
  // posent (on ne charge pas dix PDF en passant). Tant que le nouveau n'est pas là, le squelette — jamais l'ancien BAT.
  function cadre(boite, iframe, enGrand) {
    const o = { boite, iframe, grand: enGrand, url: '', pret: '', minuterie: 0 };
    iframe.addEventListener('load', () => {
      const u = iframe.getAttribute('src');
      if (!u || u === 'about:blank') return;
      o.pret = u;
      if (u === o.url) boite.removeAttribute('data-charge');
    });
    return o;
  }
  function poserCadre(o, b) {
    const url = b?.url ? L.apercu(b.url, o.grand) : '';
    if (url && url === o.pret && o.iframe.getAttribute('src') === url) { o.url = url; clearTimeout(o.minuterie); o.boite.removeAttribute('data-charge'); return; }
    o.boite.setAttribute('data-charge', '');
    if (url === o.url) return;   // déjà en route (ou le dossier arrive : le squelette en attendant)
    o.url = url;
    clearTimeout(o.minuterie);
    if (url) o.minuterie = setTimeout(() => { o.iframe.src = url; }, o.grand ? 0 : 120);
  }
  const apercu = cadre($('#bc-apercu'), $('#bc-apercu-cadre'), false);
  const grand = cadre($('#bc-grand'), $('#bc-grand-cadre'), true);
  grand.dlg = $('#bc-grand');

  // EN HAUT DE LA FICHE : le BAT du projet choisi, sa première page entière ; caché s'il n'en a pas.
  function montrerApercu(p) {
    const b = batDe(p);
    apercu.boite.hidden = !b;
    if (!b) return;
    poserCadre(apercu, b);
  }
  $('#bc-apercu-agrandir').onclick = () => ouvrirGrand();

  // EN GRAND : dans l'appli, par-dessus. ← → (↑ ↓) : le projet d'à côté ; Échap, Espace ou un clic à côté : fermer.
  function ouvrirGrand() {
    const p = projetChoisi();
    if (!p || etat.selection || etat.prospection) return;
    if (p.source === 'bat') lireDossier(p); else lireFichiers(p);
    if (!batDe(p, { attendre: true })) { oldaMessages?.toast('Ce projet n’a pas encore de BAT en PDF.'); return; }
    majGrand();
    if (!grand.dlg.open) { grand.dlg.showModal(); grand.dlg.focus(); }
  }
  function majGrand() {
    const p = projetChoisi(), c = clientFiche();
    if (!p || !c) { grand.dlg.close(); return; }
    const b = batDe(p, { attendre: true }), i = etat.ordreProjets.indexOf(cle(p)), n = etat.ordreProjets.length;
    $('#bc-grand-titre').textContent = nomClient(c) + ' · ' + nomProjet(p);
    $('#bc-grand-note').textContent = [b ? motBat(p, b) : 'Pas encore de BAT', APPS[p.source] || p.source, i >= 0 && n > 1 && (i + 1) + ' sur ' + n].filter(Boolean).join(' · ');
    const onglet = $('#bc-grand-onglet'), app = $('#bc-grand-app');
    onglet.hidden = !b?.url; if (b?.url) onglet.href = b.url;
    app.hidden = !p.url; if (p.url) { app.href = p.url; app.textContent = 'Ouvrir dans ' + (APPS[p.source] || 'son appli'); }
    $('#bc-grand-prec').disabled = i <= 0;
    $('#bc-grand-suiv').disabled = i < 0 || i >= n - 1;
    $('#bc-grand-rien').hidden = !!b;
    if (b) poserCadre(grand, b);
    else { grand.url = ''; clearTimeout(grand.minuterie); grand.boite.removeAttribute('data-charge'); grand.iframe.src = 'about:blank'; }
    // Les voisins se lisent d'avance : la flèche suivante montre leur BAT sans attendre.
    for (const k of [etat.ordreProjets[i - 1], etat.ordreProjets[i + 1]]) { const e = k && etat.elements.find((x) => cle(x) === k); if (e) { if (e.source === 'bat') lireDossier(e); else lireFichiers(e); } }
  }
  grand.dlg.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); bouger(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); bouger(-1); }
    else if (e.key === ' ' && !e.target.closest?.('a, button')) { e.preventDefault(); grand.dlg.close(); }
  });
  grand.dlg.addEventListener('click', (e) => { if (e.target === grand.dlg) grand.dlg.close(); });   // un clic à côté
  $('#bc-grand-fermer').onclick = () => grand.dlg.close();
  $('#bc-grand-prec').onclick = () => bouger(-1);
  $('#bc-grand-suiv').onclick = () => bouger(1);

  // ------------------------------------------------------------ MODIFIER (l'action finale, en bas à droite)
  // La fenêtre commune, remplie de ce qui est connu : le secteur (un choix) d'abord, le téléphone, puis le facultatif.
  $('#bc-modifier').onclick = async () => {
    if (etat.selection) { fermerSelection(); return; }   // « Terminer » : on referme la sélection
    if (etat.prospection) { agirProspection(); return; }   // « Écrire aux N entreprises » ou « Continuer »
    const c = clientFiche(), p = projetChoisi();
    if (!c) return;
    await lireFiche(c.id);
    const f = etat.fiches.get(c.id) || {};
    const notesAvant = String(f.notes || '').replace(/\s+/g, ' ').trim();
    const telAvant = f.telephone || c.tel || '';
    const champs = [];
    if (p) champs.push({ nom: 'secteur', label: 'Secteur du projet', type: 'choix', options: SECTEURS.map((s) => s.nom), valeur: nomSecteur(p.secteur) });
    champs.push({ nom: 'categorie', label: 'Catégorie du client', type: 'choix', options: CATS.map((x) => x.nom), valeur: nomCat(c.cat || '').nom });
    champs.push({ nom: 'telephone', label: 'Téléphone du client', type: 'telephone', valeur: telAvant });
    if (p) champs.push({ nom: 'prix', label: 'Prix du projet en euros (facultatif)', type: 'texte', requis: false, valeur: typeof p.prix === 'number' ? String(p.prix).replace('.', ',') : '', placeholder: 'ex. 1250,50' });
    champs.push({ nom: 'notes', label: 'Notes (facultatif)', type: 'texte', requis: false, valeur: notesAvant });
    const v = await oldaMessages.demander({ titre: 'Modifier ' + nomClient(c), texte: p ? 'Et le projet « ' + nomProjet(p) + ' ».' : '', champs, ok: 'Enregistrer' });
    if (!v) return;

    const fiche = {};
    if (v.telephone && v.telephone !== '0' && v.telephone !== telAvant) fiche.telephone = v.telephone;
    if (v.notes !== notesAvant) fiche.notes = v.notes || null;
    const cat = CATS.find((x) => x.nom === v.categorie)?.id ?? (c.cat || '');
    if (cat !== (c.cat || '')) fiche.categorie = cat || null;
    const reglage = {};
    if (p) {
      const prix = lirePrix(v.prix);
      if (prix === undefined) { oldaMessages.toast('Prix illisible : des chiffres, par exemple 1250,50.', { erreur: true }); return; }
      if (prix !== (typeof p.prix === 'number' ? p.prix : null)) reglage.prix = prix;
      const sid = SECTEURS.find((s) => s.nom === v.secteur)?.id;
      if (sid && sid !== p.secteur) reglage.secteur = sid;
    }
    if (!Object.keys(fiche).length && !Object.keys(reglage).length) { resultat('Rien n’a changé.'); return; }

    // UI optimiste : on montre le résultat tout de suite, on revient en arrière si la base refuse.
    const avant = { tel: c.tel, cat: c.cat, f: { ...f }, prix: p?.prix, secteur: p?.secteur, etatCat: etat.cat };
    if (fiche.telephone) c.tel = fiche.telephone;
    // Classé dans l'autre liste : la page suit le client (on le voit arriver, la fiche reste ouverte).
    if ('categorie' in fiche) { c.cat = fiche.categorie || undefined; etat.cat = c.cat || ''; }
    etat.fiches.set(c.id, { ...f, ...fiche });
    if (p && 'prix' in reglage) p.prix = reglage.prix ?? undefined;
    if (p && reglage.secteur) p.secteur = reglage.secteur;
    garderAdresse();
    tout();
    const faits = ['categorie' in fiche && 'catégorie', fiche.telephone && 'téléphone', 'notes' in fiche && 'notes', 'prix' in reglage && 'prix', reglage.secteur && 'secteur'].filter(Boolean);
    resultat('Enregistré : ' + faits.join(', ') + '.');
    try {
      await Promise.all([
        Object.keys(fiche).length && api('/clients/' + c.id, { method: 'PATCH', body: JSON.stringify(fiche) }).then((r) => etat.fiches.set(c.id, r)),
        p && Object.keys(reglage).length && api('/elements/' + p.source + '/' + encodeURIComponent(p.ref), { method: 'PATCH', body: JSON.stringify(reglage) }),
      ]);
    } catch (err) {
      c.tel = avant.tel; c.cat = avant.cat; etat.cat = avant.etatCat; etat.fiches.set(c.id, avant.f);
      if (p) { p.prix = avant.prix; p.secteur = avant.secteur; }
      garderAdresse();
      tout();
      resultat('Pas enregistré.');
      oldaMessages.toast(err.message, { erreur: true });
    }
  };
  // « 1 250,50 € » → 1250.5 ; vide → null ; illisible → undefined.
  function lirePrix(s) {
    const t = String(s || '').replace(/[\s €]/g, '').replace(',', '.');
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
  }
  function resultat(texte) {
    const r = $('#bc-resultat');
    r.textContent = texte + ' ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    r.hidden = false;
  }

  // ------------------------------------------------------------ L'ADRESSE (?client=…&secteur=…&q=…)
  // Un lien vers un client ou un secteur se partage et revient au rechargement.
  function lireAdresse() {
    const u = new URLSearchParams(location.search);
    const id = u.get('client') || '';
    etat.client = etat.parId.has(id) ? id : '';
    // La liste : celle de l'adresse (?cat=pro|oneshot|a-classer), celle du client demandé, sinon Pro.
    const cat = u.get('cat');
    etat.cat = etat.client ? catDe(etat.client) : cat === 'oneshot' ? 'oneshot' : cat === 'a-classer' ? '' : 'pro';
    // Tant qu'aucun client n'est classé (les premiers jours), on ouvre sur « À classer » plutôt que sur deux listes vides.
    if (!etat.client && !cat && etat.clients.length && !etat.clients.some((c) => c.cat)) etat.cat = '';
    etat.secteur = SECTEURS.some((s) => s.id === u.get('secteur')) ? u.get('secteur') : '';
    etat.q = u.get('q') || '';
    $('#bc-q').value = etat.q;
    // Un client dans l'adresse : son dernier projet s'ouvre, avec son BAT (comme un clic sur lui).
    if (etat.client) { etat.choisi = premierProjet(); lireFiche(etat.client); lireDossiersDe(etat.client); }
    if (u.get('vue') === 'prospection' && !etat.client && !etat.prospection) ouvrirProspection();
  }
  function garderAdresse() {
    const u = new URLSearchParams();
    if (etat.cat !== 'pro') u.set('cat', etat.cat || 'a-classer');
    if (etat.client) u.set('client', etat.client);
    if (etat.secteur) u.set('secteur', etat.secteur);
    if (etat.q) u.set('q', etat.q);
    if (etat.prospection) u.set('vue', 'prospection');
    history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : ''));
  }

  // ------------------------------------------------------------ LA RECHERCHE
  // Chaque frappe répond tout de suite (80 ms : on laisse finir le mot). ↓ ↑ passent d'un projet à l'autre sans quitter le
  // champ ; Entrée montre en grand le BAT du projet choisi (sinon du premier) ; Échap efface.
  let minuterie = 0;
  const q = $('#bc-q');
  function appliquerRecherche() {
    clearTimeout(minuterie);
    if (q.value === etat.q) return;
    etat.q = q.value; etat.prospection = null;
    if (!enRecherche()) etat.limite = false;
    garderAdresse(); tout();
    if (!enRecherche() || etat.selection) return;
    // UN SEUL CLIENT RÉPOND : son dernier projet s'ouvre, son BAT à droite — taper le nom d'un client suffit (17/12/2026).
    // Plusieurs : le BAT du premier se prépare (Entrée le montre sans attendre).
    const [premier] = etat.ordreProjets;
    if (etat.ordre.length === 1 && premier && !etat.ordreProjets.includes(etat.choisi)) choisirProjet(premier);
    else if (premier) lireDossier(etat.elements.find((x) => cle(x) === premier));
  }
  q.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(appliquerRecherche, 80); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && q.value) { e.preventDefault(); q.value = ''; appliquerRecherche(); return; }
    if (etat.selection || etat.prospection || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); appliquerRecherche(); bouger(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter') {
      e.preventDefault(); appliquerRecherche();
      if (!etat.ordreProjets.includes(etat.choisi) && etat.ordreProjets.length) choisirProjet(etat.ordreProjets[0], { defiler: true });
      ouvrirGrand();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && etat.prospection && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !window.oldaMessages?.ouverte()) { fermerProspection(); return; }
    if (e.key === 'Escape' && etat.selection && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !window.oldaMessages?.ouverte()) fermerSelection();
  });
  // AU CLAVIER, D'OÙ QU'ON SOIT (sauf en train d'écrire, ou une fenêtre ouverte) :
  //   « / » ou n'importe quelle lettre → la recherche (la lettre tapée remplace l'ancienne recherche : on cherche quelqu'un
  //   d'autre) ; ↓ ↑ → le projet d'à côté ; Espace → le BAT du projet choisi en grand.
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || grand.dlg.open || window.oldaMessages?.ouverte()) return;
    const a = document.activeElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(a?.tagName) || a?.isContentEditable) return;
    if (e.key === '/') { e.preventDefault(); q.focus(); return; }
    if (etat.selection || etat.prospection) return;
    const surLigne = !!a?.closest?.('#bc-projets .bc-ligne'), libre = !a || a === document.body;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (surLigne || libre)) { e.preventDefault(); bouger(e.key === 'ArrowDown' ? 1 : -1, { focus: surLigne }); return; }
    if (e.key === ' ' && libre && projetChoisi()) { e.preventDefault(); ouvrirGrand(); return; }
    if (e.key.length === 1 && e.key !== ' ') { q.focus(); q.select(); }   // la lettre suit le focus : elle s'écrit dans le champ
  });

  function tout() { rendreCategories(); rendreSecteurs(); rendreClients(); rendreProjets(); rendreFiche(); }

  rendreFiche();
  // L'OUVERTURE (17/12/2026) : l'écran se dessine tout de suite avec l'index gardé sur le poste, sans attendre le réseau.
  // LA BASE À JOUR TOUT DE SUITE (07/12/2026, Charlie : « ça doit se mettre à jour direct ») : la base dit si quelque chose a
  // changé, relit les apps (BAT Studio, Trotec Maker, Tarif Laser), puis redit. Sans réponse : la synchro de chaque heure reste.
  const garde = L.lireCache(localStorage);
  if (garde) poser(garde);
  if (document.hasFocus()) q.focus({ preventScroll: true });   // jamais volé au Dashboard quand il prépare l'appli cachée
  charger().then(() => api('/sync', { method: 'POST' })).then(() => charger()).catch(() => {});
})();
