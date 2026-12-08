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
   relais /olda-bat/ du Dashboard — voir « LES BULLES DU PROJET » plus bas. */
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, texte) => { const n = document.createElement(tag); if (cls) n.className = cls; if (texte != null) n.textContent = texte; return n; };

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
  const plat = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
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
    client: '',        // l'id du client choisi à gauche, '' = tous
    secteur: '',       // '' = tous
    q: '',
    choisi: null,      // la clé du projet choisi au centre
    fiches: new Map(), // id → fiche entière (notes), lue à l'ouverture
    supprimes: new Set(), // les ids supprimés depuis cette page : une synchro partie avant ne les fait pas revenir à l'écran
  };

  // ------------------------------------------------------------ LA BASE
  async function api(chemin, options = {}) {
    const r = await fetch('/base' + chemin, { cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', 'X-Olda': '1', ...(options.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'La base commune ne répond pas (' + r.status + ').');
    return d;
  }

  async function charger() {
    try {
      const d = await api('/index');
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
      lireAdresse();
      tout();
    } catch (err) {
      $('#bc-n-clients').textContent = 'Base indisponible';
      $('#bc-projets').replaceChildren(vide('La base commune ne répond pas. Rechargez la page dans un instant.'));
      oldaMessages?.toast(err.message, { erreur: true });
    }
  }

  // ------------------------------------------------------------ LES FILTRES
  // Chaque mot tapé doit se trouver dans le projet ou dans son client (« acme polo 2026 » marche).
  const mots = () => plat(etat.q).split(/\s+/).filter(Boolean);
  function trouve(e, m) {
    if (!m.length) return true;
    const c = etat.parId.get(e.c);
    return m.every((x) => e.mots_.includes(x) || c?.mots_.includes(x));
  }
  const clientTrouve = (c, m) => m.length > 0 && m.every((x) => c.mots_.includes(x));
  // Les projets, tous filtres appliqués sauf ceux qu'on demande d'ignorer (pour compter les secteurs et les clients).
  function projets({ sansSecteur = false, sansClient = false, sansCat = false } = {}) {
    const m = mots();
    return etat.elements.filter((e) => (sansCat || catDe(e.c) === etat.cat)
      && (sansClient || !etat.client || e.c === etat.client)
      && (sansSecteur || !etat.secteur || e.secteur === etat.secteur)
      && trouve(e, m));
  }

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
  function clientsVisibles(cat) {
    const m = mots(), avec = new Set(projets({ sansClient: true, sansCat: true }).map((e) => e.c));
    return etat.clients.filter((c) => (c.cat || '') === cat && (avec.has(c.id) || (!etat.secteur && (!m.length || clientTrouve(c, m)))));
  }
  function rendreCategories() {
    const reste = etat.clients.some((c) => !c.cat);
    // « À classer » n'apparaît que s'il y en a (ou si on y est encore : le dernier vient d'être classé).
    const cats = CATS.filter((c) => c.id || reste || etat.cat === '');
    const frag = document.createDocumentFragment();
    for (const c of cats) {
      const b = el('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(etat.cat === c.id));
      b.append(el('span', '', c.nom), el('span', 'bc-compte', String(clientsVisibles(c.id).length)));
      b.onclick = () => { if (etat.cat === c.id && !etat.prospection) return; etat.prospection = null; etat.cat = c.id; etat.client = ''; etat.choisi = null; etat.selection?.clear(); garderAdresse(); tout(); };
      frag.append(b);
    }
    $('#bc-cats').replaceChildren(frag);
  }
  function rendreClients() {
    const m = mots(), liste = projets({ sansClient: true });
    const n = new Map();
    for (const e of liste) n.set(e.c, (n.get(e.c) || 0) + 1);
    const visibles = clientsVisibles(etat.cat).sort(ordreClients);
    etat.ordre = visibles.map((c) => c.id);
    const frag = document.createDocumentFragment();
    if (etat.selection) {
      frag.append(ligneCase('', 'Tout sélectionner', visibles.length));
      for (const c of visibles) frag.append(ligneCase(c.id, nomClient(c), n.get(c.id) || 0));
    } else {
      frag.append(lienClient('', nomCat(etat.cat).tous, liste.length));
      for (const c of visibles) frag.append(lienClient(c.id, nomClient(c), n.get(c.id) || 0));
    }
    if (!visibles.length) frag.append(el('p', 'olda-cote__note bc-rien', m.length || etat.secteur ? 'Aucun client ne répond.' : 'Aucun client ' + (etat.cat === 'pro' ? 'Pro' : etat.cat === 'oneshot' ? 'One Shot' : 'à classer') + '.'));
    $('#bc-clients').replaceChildren(frag);
    $('#bc-n-clients').textContent = visibles.length + (visibles.length > 1 ? ' clients' : ' client') + (m.length || etat.secteur ? ' trouvés' : '');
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
  const nb = (n, un, plusieurs) => n + ' ' + (n > 1 ? plusieurs : un);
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

  function choisirClient(id) {
    etat.prospection = null;
    etat.client = id;
    etat.choisi = null;
    garderAdresse();
    tout();
    if (id) {
      lireFiche(id);
      lireDossiersDe(id);
    }
  }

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
    if (etat.prospection) { rendreProspection(); return; }
    const liste = projets().sort((a, b) => String(b.maj || '').localeCompare(String(a.maj || '')));
    const c = etat.parId.get(etat.client);
    $('#bc-t-projets').textContent = c ? nomClient(c) : nomCat(etat.cat).titre;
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
      // Tous les clients : groupés par client (dans l'ordre de la liste à gauche), le plus récent d'abord dans chacun.
      const groupes = new Map();
      for (const e of liste) { if (!groupes.has(e.c)) groupes.set(e.c, []); groupes.get(e.c).push(e); }
      const ordre = [...groupes.keys()].sort((a, b) => ordreClients(etat.parId.get(a), etat.parId.get(b)));
      for (const id of ordre) {
        const g = groupes.get(id);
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
    b.type = 'button';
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
    b.onclick = () => { etat.choisi = cle(e); lireDossier(e); rendreProjets(); rendreFiche(); lireFiche(e.c); };
    b.ondblclick = () => { if (e.url) window.open(e.url, '_blank', 'noopener'); };
    return b;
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
    if (etat.selection) { $('#bc-modifier').disabled = false; rendreSelection(); return; }
    if (etat.prospection) { ficheProspection(); return; }
    const c = clientFiche(), p = projetChoisi(), boite = $('#bc-fiche');
    $('#bc-modifier').disabled = !c;
    if (!c) {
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
    const notes = el('p', 'bc-notes' + (f.notes ? '' : ' bc-muet'), f.notes || (etat.fiches.has(c.id) ? 'Aucune note.' : 'Chargement des notes'));
    contact.append(notes);
    frag.append(contact);
    frag.append(remarques(c, p, f));

    // Le projet choisi : prix, secteur, statut, l'app, puis ses liens (le projet lui-même et les pièces du même nom).
    const bloc = el('section', 'bc-bloc');
    if (p) {
      bloc.append(el('h3', 'olda-intertitre', 'Projet'));
      bloc.append(el('p', 'bc-projet', nomProjet(p)));
      bloc.append(rangee('Prix', typeof p.prix === 'number' ? euros(p.prix) : 'Pas encore de prix'));
      bloc.append(rangee('Secteur', nomSecteur(p.secteur)));
      const st = rangee('Statut', '');
      st.lastChild.replaceChildren(ETATS[p.etat] ? pastilleEtat(p.etat) : document.createTextNode('Inconnu'));
      bloc.append(st);
      // Un projet BAT Studio : son numéro et sa version sont dans ses bulles, qui prennent la place de ces deux rangées.
      if (p.source === 'bat') bloc.append(bulles(p));
      else {
        bloc.append(rangee(TYPES[p.type] || 'Projet', [APPS[p.source] || p.source, p.numero && 'n° ' + p.numero].filter(Boolean).join(' · ')));
        if (p.reference) bloc.append(rangee('Référence', p.reference));
        bloc.append(recapBase(p));
      }
      const liens = el('div', 'bc-liens');
      if (p.url) liens.append(lien(p, 'Ouvrir dans ' + (APPS[p.source] || 'son app')));
      const titre = plat(p.titre), numero = p.numero;
      const pieces = tous.filter((e) => e !== p && e.url && ((titre && plat(e.titre) === titre) || (numero && e.numero === numero))).slice(0, 3);
      for (const e of pieces) liens.append(lien(e, (TYPES[e.type] || 'Pièce') + ' · ' + (APPS[e.source] || e.source)));
      if (liens.childElementCount) bloc.append(liens);
    } else {
      bloc.append(el('h3', 'olda-intertitre', 'Projet'));
      bloc.append(el('p', 'bc-muet', 'Choisissez un projet au centre pour voir son prix, son secteur et ses liens.'));
    }
    frag.append(bloc);
    // Supprimer, isolé en bas de la fiche (un lien rouge, pas un bouton plein : l'action de l'écran reste Modifier).
    const suppr = el('button', 'olda-btn olda-btn--texte olda-btn--danger bc-supprimer', 'Supprimer ce client');
    suppr.type = 'button';
    suppr.onclick = () => supprimerClient(c);
    frag.append(suppr);
    boite.replaceChildren(frag);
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
  const BAT = '/olda-bat/api';
  const dossiers = new Map();   // ref → { charge } | { erreur } | { absent } | le dossier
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
    if (e?.source !== 'bat' || !/^[\w-]{1,100}$/.test(e.ref) || (dossiers.has(e.ref) && !dossiers.get(e.ref).erreur)) return;
    dossiers.set(e.ref, { charge: true });
    const fin = (d) => { dossiers.set(e.ref, d); if (projetChoisi()?.ref === e.ref && projetChoisi()?.source === 'bat') rendreFiche(); };
    chargerDossier(e.ref).then(fin, () => fin({ erreur: true }));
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
      tuile('bat', 'BAT', d.bat ? 'v' + d.bat.version : att, { ouvrir: d.bat?.url, ton: d.bat && (valide ? 'ok' : modif ? 'attente' : ''), titre: 'Voir le PDF du BAT' + (valide ? ' (validé)' : modif ? ' (à modifier)' : '') }),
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
      tuile('bat', 'BAT', bat ? 'PDF' : att, { ouvrir: bat && urlFichier(bat), ton: bat && (valide ? 'ok' : modif ? 'attente' : ''), titre: bat ? 'Voir le BAT : ' + bat.nom : 'Pas encore de BAT en PDF' }),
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

  // Une tuile du récap : <a> qui montre (ouvrir), <button> qui copie (copier), ou <button disabled> (pointillée).
  function tuile(icone, nom, mot, { ouvrir, copier, ton, titre }) {
    const t = el(ouvrir ? 'a' : 'button', 'm-recap__piece' + (ton ? ' m-recap__piece--' + ton : ''));
    const ic = el('span', 'olda-i olda-i--' + icone);
    ic.setAttribute('aria-hidden', 'true');
    t.append(ic, el('span', 'm-recap__nom', nom), el('span', 'm-recap__etat', mot));
    t.title = titre;
    if (ouvrir) { t.href = ouvrir; t.target = '_blank'; t.rel = 'noopener'; return t; }
    t.type = 'button';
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
    if (etat.client) { lireFiche(etat.client); lireDossiersDe(etat.client); }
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
  let minuterie = 0;
  $('#bc-q').addEventListener('input', (e) => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => { etat.q = e.target.value; etat.prospection = null; garderAdresse(); tout(); }, 80);
  });
  $('#bc-q').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.target.value = ''; etat.q = ''; garderAdresse(); tout(); }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && etat.prospection && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !window.oldaMessages?.ouverte()) { fermerProspection(); return; }
    if (e.key === 'Escape' && etat.selection && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !window.oldaMessages?.ouverte()) fermerSelection();
  });
  // « / » met dans la recherche, d'où qu'on soit (sauf en train d'écrire).
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || window.oldaMessages?.ouverte()) return;
    e.preventDefault(); $('#bc-q').focus();
  });

  function tout() { rendreCategories(); rendreSecteurs(); rendreClients(); rendreProjets(); rendreFiche(); }

  rendreFiche();
  // LA BASE À JOUR TOUT DE SUITE (07/12/2026, Charlie : « ça doit se mettre à jour direct ») : on montre ce qu'elle a,
  // on lui fait relire les apps (BAT Studio, Trotec Maker, Tarif Laser), puis on remontre. Sans réponse : la synchro de
  // chaque heure reste.
  charger().then(() => api('/sync', { method: 'POST' })).then(() => charger()).catch(() => {});
})();
