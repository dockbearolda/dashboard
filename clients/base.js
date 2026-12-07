/* BASE CLIENTS & PROJETS (07/12/2026) — voir l'en-tête de index.html.
   Tout se lit une fois (GET /base/index : toutes les fiches et tous les éléments, compacts) et se filtre ici, sans réseau :
   chaque frappe répond tout de suite. La fiche entière d'un client (ses notes) se lit à son ouverture.
   Écritures (UI optimiste, retour arrière si la base refuse) :
     PATCH /base/clients/<id>               { telephone?, notes? }
     PATCH /base/elements/<source>/<ref>    { prix?, secteur? }   (null : pas de prix / le secteur de l'app)
   Les bulles d'un projet BAT Studio (le BAT, son devis, leurs liens client, les logos) : lues dans BAT Studio par le
   relais /olda-bat/ du Dashboard — voir « LES BULLES DU PROJET » plus bas. */
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, texte) => { const n = document.createElement(tag); if (cls) n.className = cls; if (texte != null) n.textContent = texte; return n; };

  const SECTEURS = [{ id: 'dtf', nom: 'DTF' }, { id: 'trotec', nom: 'Trotec' }, { id: 'sous-traitance', nom: 'Sous-traitance' }, { id: 'autre', nom: 'Autre' }];
  const nomSecteur = (id) => SECTEURS.find((s) => s.id === id)?.nom || 'Autre';
  const APPS = { bat: 'BAT Studio', laser: 'Trotec Maker', devis: 'Devis textile', planning: 'Planning', 'tarif-laser': 'Tarif Laser', planche: 'Gabarit Trotec', chiffrage: 'Chiffrage', pressage: 'Pressage' };
  const TYPES = { projet: 'Projet', bat: 'BAT', devis: 'Devis', opportunite: 'Opportunité', commande: 'Commande', chiffrage: 'Chiffrage', fiche: 'Fiche', gabarit: 'Gabarit' };
  const ETATS = { brouillon: ['Brouillon', ''], attente: ['En attente', 'warn'], modif: ['À modifier', 'warn'], valide: ['Validé', 'ok'], refuse: ['Refusé', 'danger'], termine: ['Terminé', 'ok'] };
  const EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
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
    client: '',        // l'id du client choisi à gauche, '' = tous
    secteur: '',       // '' = tous
    q: '',
    choisi: null,      // la clé du projet choisi au centre
    fiches: new Map(), // id → fiche entière (notes), lue à l'ouverture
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
      etat.clients = (d.clients || []).slice().sort((a, b) => nomClient(a).localeCompare(nomClient(b), 'fr'));
      etat.parId = new Map(etat.clients.map((c) => [c.id, c]));
      etat.elements = (d.elements || []).filter((e) => etat.parId.has(e.c));
      for (const e of etat.elements) e.mots_ = plat([nomProjet(e), e.numero, e.reference, e.mots, TYPES[e.type], APPS[e.source], nomSecteur(e.secteur), ETATS[e.etat]?.[0]].join(' '));
      for (const c of etat.clients) c.mots_ = plat([c.nom, c.code, c.societe, c.tel].join(' '));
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
  function projets({ sansSecteur = false, sansClient = false } = {}) {
    const m = mots();
    return etat.elements.filter((e) => (sansClient || !etat.client || e.c === etat.client)
      && (sansSecteur || !etat.secteur || e.secteur === etat.secteur)
      && trouve(e, m));
  }

  // ------------------------------------------------------------ À GAUCHE : LES CLIENTS
  function rendreClients() {
    const m = mots(), liste = projets({ sansClient: true });
    const n = new Map();
    for (const e of liste) n.set(e.c, (n.get(e.c) || 0) + 1);
    // Un client se montre s'il a un projet qui répond, ou si son nom répond (et qu'aucun secteur n'est imposé).
    const visibles = etat.clients.filter((c) => n.has(c.id) || (!etat.secteur && (!m.length || clientTrouve(c, m))));
    const frag = document.createDocumentFragment();
    frag.append(lienClient('', 'Tous les clients', liste.length));
    for (const c of visibles) frag.append(lienClient(c.id, nomClient(c), n.get(c.id) || 0));
    if (!visibles.length) frag.append(el('p', 'olda-cote__note bc-rien', 'Aucun client ne répond.'));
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
  function choisirClient(id) {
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
    const liste = projets().sort((a, b) => String(b.maj || '').localeCompare(String(a.maj || '')));
    const c = etat.parId.get(etat.client);
    $('#bc-t-projets').textContent = c ? nomClient(c) : 'Tous les clients';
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
      // Tous les clients : groupés par client (A → Z), le plus récent d'abord dans chacun.
      const groupes = new Map();
      for (const e of liste) { if (!groupes.has(e.c)) groupes.set(e.c, []); groupes.get(e.c).push(e); }
      const ordre = [...groupes.keys()].sort((a, b) => nomClient(etat.parId.get(a)).localeCompare(nomClient(etat.parId.get(b)), 'fr'));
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

  async function lireFiche(id) {
    if (etat.fiches.has(id)) return;
    try {
      const f = await api('/clients/' + id);
      etat.fiches.set(id, f);
      if (clientFiche()?.id === id) rendreFiche();
    } catch (_) { /* la fiche reste celle de l'index (sans notes) : rien à dire de plus */ }
  }

  function rendreFiche() {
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
    $('#bc-n-fiche').textContent = [tous.length + (tous.length > 1 ? ' projets' : ' projet'), avecPrix(tous) && euros(somme(tous))].filter(Boolean).join(' · ');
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
    boite.replaceChildren(frag);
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

  // Quatre bulles, une par ligne, toujours à la même place (le BAT, le devis, le lien du BAT, le lien du devis), puis les logos.
  // Une pièce qui n'existe pas encore garde sa place, en gris : rien ne bouge quand le dossier arrive.
  function bulles(p) {
    const d = dossiers.get(p.ref) || { charge: true };
    const boite = el('div', 'bc-pieces');
    const grille = el('div', 'bc-bulles');
    const att = d.charge ? 'Chargement' : 'Pas encore';
    const v = (n) => (n ? 'V' + n : '');
    grille.append(
      bulle('bat', 'BAT', d.bat ? [v(d.bat.version), p.numero && 'n° ' + p.numero].filter(Boolean).join(' · ') || 'PDF' : att, d.bat?.url),
      bulle('devis', 'Devis', d.devis ? [d.devis.numero && 'n° ' + d.devis.numero, typeof d.devis.total === 'number' && euros(d.devis.total)].filter(Boolean).join(' · ') || 'PDF' : att, d.devis?.url),
      bulle('lien', 'Lien du BAT', d.lienBat ? ['validation client', v(d.lienBat.version)].filter(Boolean).join(' · ') : att, d.lienBat?.url, true),
      bulle('lien', 'Lien du devis', d.lienDevis ? 'validation client' : att, d.lienDevis?.url, true),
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
        else a.append(el('span', 'bc-logo__type', 'PDF'));
        rang.append(a);
      }
      if (d.logos.length > MAX && p.url) {
        const plus = el('a', 'bc-logo bc-logo__type', '+' + (d.logos.length - MAX));
        plus.href = p.url; plus.target = '_blank'; plus.rel = 'noopener'; plus.title = 'Tous les logos dans BAT Studio';
        rang.append(plus);
      }
      boite.append(rang);
    }
    return boite;
  }
  function bulle(icone, nom, detail, url, copier) {
    const tete = el('span', 'olda-i olda-i--' + icone);
    tete.setAttribute('aria-hidden', 'true');
    const texte = el('span', 'bc-bulle__texte');
    texte.append(el('span', 'bc-bulle__nom', nom), el('span', 'bc-bulle__detail', detail));
    if (!url) {
      const s = el('span', 'bc-bulle bc-bulle--vide');
      s.append(tete, texte);
      return s;
    }
    const a = el('a', 'bc-bulle');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    a.append(tete, texte);
    if (!copier) return a;
    // Un lien client se copie d'un geste (pour WhatsApp) : le bouton à côté, la bulle elle-même ouvre la page du client.
    const d = el('span', 'bc-bulle__duo');
    const b = el('button', 'bc-bulle__copier');
    b.type = 'button'; b.title = 'Copier le lien'; b.setAttribute('aria-label', 'Copier le ' + nom.toLowerCase());
    const ic = el('span', 'olda-i olda-i--copier'); ic.setAttribute('aria-hidden', 'true');
    b.append(ic);
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(url); oldaMessages?.toast(nom + ' copié.'); }
      catch (_) { oldaMessages?.toast('Copie impossible : ouvrez le lien et copiez son adresse.', { erreur: true }); }
    };
    d.append(a, b);
    return d;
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
    const c = clientFiche(), p = projetChoisi();
    if (!c) return;
    await lireFiche(c.id);
    const f = etat.fiches.get(c.id) || {};
    const notesAvant = String(f.notes || '').replace(/\s+/g, ' ').trim();
    const telAvant = f.telephone || c.tel || '';
    const champs = [];
    if (p) champs.push({ nom: 'secteur', label: 'Secteur du projet', type: 'choix', options: SECTEURS.map((s) => s.nom), valeur: nomSecteur(p.secteur) });
    champs.push({ nom: 'telephone', label: 'Téléphone du client', type: 'telephone', valeur: telAvant });
    if (p) champs.push({ nom: 'prix', label: 'Prix du projet en euros (facultatif)', type: 'texte', requis: false, valeur: typeof p.prix === 'number' ? String(p.prix).replace('.', ',') : '', placeholder: 'ex. 1250,50' });
    champs.push({ nom: 'notes', label: 'Notes (facultatif)', type: 'texte', requis: false, valeur: notesAvant });
    const v = await oldaMessages.demander({ titre: 'Modifier ' + nomClient(c), texte: p ? 'Et le projet « ' + nomProjet(p) + ' ».' : '', champs, ok: 'Enregistrer' });
    if (!v) return;

    const fiche = {};
    if (v.telephone && v.telephone !== '0' && v.telephone !== telAvant) fiche.telephone = v.telephone;
    if (v.notes !== notesAvant) fiche.notes = v.notes || null;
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
    const avant = { tel: c.tel, f: { ...f }, prix: p?.prix, secteur: p?.secteur };
    if (fiche.telephone) c.tel = fiche.telephone;
    etat.fiches.set(c.id, { ...f, ...fiche });
    if (p && 'prix' in reglage) p.prix = reglage.prix ?? undefined;
    if (p && reglage.secteur) p.secteur = reglage.secteur;
    tout();
    const faits = [fiche.telephone && 'téléphone', 'notes' in fiche && 'notes', 'prix' in reglage && 'prix', reglage.secteur && 'secteur'].filter(Boolean);
    resultat('Enregistré : ' + faits.join(', ') + '.');
    try {
      await Promise.all([
        Object.keys(fiche).length && api('/clients/' + c.id, { method: 'PATCH', body: JSON.stringify(fiche) }).then((r) => etat.fiches.set(c.id, r)),
        p && Object.keys(reglage).length && api('/elements/' + p.source + '/' + encodeURIComponent(p.ref), { method: 'PATCH', body: JSON.stringify(reglage) }),
      ]);
    } catch (err) {
      c.tel = avant.tel; etat.fiches.set(c.id, avant.f);
      if (p) { p.prix = avant.prix; p.secteur = avant.secteur; }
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
    etat.secteur = SECTEURS.some((s) => s.id === u.get('secteur')) ? u.get('secteur') : '';
    etat.q = u.get('q') || '';
    $('#bc-q').value = etat.q;
    if (etat.client) { lireFiche(etat.client); lireDossiersDe(etat.client); }
  }
  function garderAdresse() {
    const u = new URLSearchParams();
    if (etat.client) u.set('client', etat.client);
    if (etat.secteur) u.set('secteur', etat.secteur);
    if (etat.q) u.set('q', etat.q);
    history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : ''));
  }

  // ------------------------------------------------------------ LA RECHERCHE
  let minuterie = 0;
  $('#bc-q').addEventListener('input', (e) => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => { etat.q = e.target.value; garderAdresse(); tout(); }, 80);
  });
  $('#bc-q').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.target.value = ''; etat.q = ''; garderAdresse(); tout(); }
  });
  // « / » met dans la recherche, d'où qu'on soit (sauf en train d'écrire).
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || window.oldaMessages?.ouverte()) return;
    e.preventDefault(); $('#bc-q').focus();
  });

  function tout() { rendreSecteurs(); rendreClients(); rendreProjets(); rendreFiche(); }

  rendreFiche();
  charger();
})();
