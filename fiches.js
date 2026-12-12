/* LA FICHE D'UN CLIENT (27/11/2026, Charlie : « je tape un client, je vois instantanément
   ses projets, les liens envoyés, une petite coche verte s'il a validé — simple et efficace ;
   rangés textile puis Trotec »). Une seule fiche pour les trois recherches : le Dashboard (en
   haut), BAT Studio et Trotec Maker. Les données : BAT Studio /api/clients/fiches
   (server/fiches.mjs), qui lit aussi Trotec Maker.

   Chargé par chaque appli : <script src="https://olda.myolda.com/fiches.js" defer></script>
   window.oldaFiches :
     rendre(conteneur, q, { max, ouvrir })  la fiche des clients qui répondent à q (rien si q est vide) ;
                                             rend le nombre de clients montrés, se redessine quand les données arrivent
     barre(hote)                             le champ « Chercher un client » et son panneau (le Dashboard)
     precharger()                            lit les données sans attendre la frappe
   Clic droit, sélection multiple et Supprimer : le standard commun (selection.js, chargé d'ici s'il manque).
   Les couleurs : olda.css (--ok, --warn, --danger, --muted…). */
(() => {
  if (window.oldaFiches) return;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const myolda = /\.myolda\.com$/.test(location.hostname);
  const script = document.currentScript;
  // Comme bulle.js : sur myolda.com l'appli relaie /olda-bat/… à BAT Studio (même adresse, le cookie Access suit).
  const API = (script && script.dataset.bat) || (local && new URLSearchParams(location.search).get('bat'))
    || (location.hostname === 'bat.myolda.com' || local ? location.origin
      : myolda ? location.origin + '/olda-bat' : 'https://bat.myolda.com');

  // ---- les données : relues au plus toutes les 30 s, gardées pour un affichage immédiat ----
  const CLE = 'olda_fiches';
  let clients = null, lu = 0, enCours = null;
  const abonnes = new Set();
  try { const c = JSON.parse(sessionStorage.getItem(CLE) || 'null'); if (Array.isArray(c?.clients)) clients = c.clients; } catch (_) {}
  function charger(force) {
    if (enCours || (!force && Date.now() - lu < 30000)) return enCours;
    enCours = fetch(API + '/api/clients/fiches', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && Array.isArray(j.clients)) {
          clients = j.clients; lu = Date.now();
          try { sessionStorage.setItem(CLE, JSON.stringify({ clients })); } catch (_) {}
          for (const f of abonnes) f();
        }
      })
      .catch(() => {})
      .finally(() => { enCours = null; });
    return enCours;
  }

  // ---- la recherche : le nom du client (espaces, accents, apostrophes ignorés), ou un projet ----
  const cle = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const compact = (v) => cle(v).replace(/ /g, '');
  function chercher(q) {
    const k = cle(q), kc = compact(q);
    if (kc.length < 2 || !clients) return [];
    const rang = (f) => {
      const c = compact(f.client), mots = cle(f.client).split(' ');
      if (c === kc) return 0;
      if (c.startsWith(kc)) return 1;
      if (mots.some((m) => m.startsWith(k.split(' ')[0])) && c.includes(kc)) return 2;
      if (c.includes(kc)) return 3;
      if ([...f.textile, ...f.trotec].some((l) => cle(l.projet).includes(k))) return 4;
      return -1;
    };
    return clients.map((f) => [rang(f), f]).filter(([r]) => r >= 0)
      .sort((a, b) => a[0] - b[0] || String(b[1].maj || '').localeCompare(String(a[1].maj || ''))).map(([, f]) => f);
  }

  // ---- le dessin ----
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jour = (iso) => { const d = new Date(iso || ''); return Number.isNaN(d.getTime()) || !iso ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); };
  const I = {
    valide: '<path d="M20 6 9 17l-5-5"/>',
    attente: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    modif: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5"/><path d="M12 16h.01"/>',
    brouillon: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    copier: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    croix: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    ouvrir: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const MOT = { valide: 'Validé', attente: 'Attente du client', modif: 'À modifier', brouillon: 'Brouillon' };
  function meta(l, cote) {
    const out = [];
    if (cote === 'trotec' && l.detail) out.push(l.detail);
    if (l.etat === 'brouillon') out.push('pas encore envoyé');
    else if (l.envoyeLe) out.push(`${cote === 'textile' && l.version ? 'v' + l.version + ' ' : ''}envoyé le ${jour(l.envoyeLe)}`);
    if (l.etat === 'valide' && l.valideLe) out.push(`validé${l.par ? ' par ' + l.par : ''} le ${jour(l.valideLe)}`);
    if (l.note && !demandeDe(l)) out.push(`« ${l.note} »`);   // la demande en cours : dans le carré, sous le nom
    return out.join(' · ');
  }
  // LA DEMANDE DU CLIENT, DANS UN CARRÉ SOUS SON NOM (28/11/2026, Le Carpaccio : « il a fait des
  // modifications, on ne sait pas où les voir » ; Charlie : « sous son nom, dans la recherche, un
  // carré avec l'indication »). Ses mots en entier, textile par textile, et « Refaire le BAT ».
  // Un BAT Studio d'avant (sans `demande`) : sa note seule.
  const demandeDe = (l) => (l.etat !== 'modif' ? null
    : l.demande?.textiles?.length ? l.demande : l.note ? { textiles: [{ nom: '', note: l.note }] } : null);
  function carre(l) {
    const d = demandeDe(l);
    if (!d) return '';
    const quand = jour(d.le);
    const ouvrir = sur(l.ouvrir);
    return `<div class="ofi-demande" role="note">
      <div class="ofi-dem-tete">${svg(I.modif)}<b>Le client demande une modification</b><small>${esc([l.projet, l.version ? 'v' + l.version : '', quand].filter(Boolean).join(' · '))}</small></div>
      ${d.textiles.map((x) => `<p>${x.nom && d.textiles.length > 1 ? `<span>${esc(x.nom)}</span>` : ''}${esc(x.note)}</p>`).join('')}
      ${ouvrir ? `<a class="ofi-refaire" href="${esc(ouvrir)}" target="_blank" rel="noopener" data-ouvrir>Refaire le BAT</a>` : ''}
    </div>`;
  }
  const sur = (u) => (/^https?:\/\//.test(String(u || '')) ? u : '');
  function ligne(l, cote) {
    l = { ...l, lien: sur(l.lien), ouvrir: sur(l.ouvrir) };
    return `<div class="ofi-ligne" data-etat="${esc(l.etat)}" data-sel="${esc(cote)}|${esc(l.id || '')}|${esc(l.projet)}">
      <span class="ofi-ic">${svg(I[l.etat] || I.attente)}</span>
      <span class="ofi-txt"><b>${esc(l.projet)}</b><small>${esc(meta(l, cote))}</small></span>
      <span class="ofi-pil">${MOT[l.etat] || ''}</span>
      ${l.lien ? `<button type="button" class="ofi-bt" data-copier="${esc(l.lien)}" aria-label="Copier le lien envoyé au client" title="Copier le lien envoyé au client">${svg(I.copier)}</button>` : '<span class="ofi-bt ofi-vide" aria-hidden="true"></span>'}
      ${l.ouvrir ? `<a class="ofi-bt" href="${esc(l.ouvrir)}" target="_blank" rel="noopener" data-ouvrir aria-label="Ouvrir" title="Ouvrir">${svg(I.ouvrir)}</a>` : '<span class="ofi-bt ofi-vide" aria-hidden="true"></span>'}
      <button type="button" class="ofi-bt ofi-suppr" data-suppr="${esc(cote)}" data-id="${esc(l.id)}" data-projet="${esc(l.projet)}" aria-label="Supprimer ce projet définitivement" title="Supprimer ce projet définitivement">${svg(I.croix)}</button>
    </div>`;
  }
  const MAX_LIGNES = 6;
  function section(f, cote, titre) {
    const l = f[cote];
    if (!l.length) return '';
    const plus = l.length - MAX_LIGNES;
    return `<div class="ofi-sec"><h3>${titre}</h3>${l.slice(0, MAX_LIGNES).map((x) => ligne(x, cote)).join('')}
      ${plus > 0 ? `<div class="ofi-reste" hidden>${l.slice(MAX_LIGNES).map((x) => ligne(x, cote)).join('')}</div><button type="button" class="ofi-plus" data-plus>${plus} de plus</button>` : ''}</div>`;
  }
  function fiche(f) {
    const n = f.textile.length + f.trotec.length;
    return `<article class="ofi-fiche" data-cle="${esc(f.cle)}">
      <header><button type="button" class="ofi-nom" data-client title="Ouvrir le client">${esc(f.client)}</button>${f.ok ? `<span class="ofi-ok" title="Tout ce qui est parti chez lui est validé">${svg(I.valide)}</span>` : ''}
        <small>${n} projet${n > 1 ? 's' : ''}</small>
        <button type="button" class="ofi-bt ofi-suppr" data-suppr="client" aria-label="Supprimer le client ${esc(f.client)} définitivement" title="Supprimer le client et tous ses projets, définitivement">${svg(I.croix)}</button></header>
      ${[...f.textile, ...f.trotec].map(carre).join('')}
      ${section(f, 'textile', 'Textile')}${section(f, 'trotec', 'Trotec')}
    </article>`;
  }

  // ---- le geste ----
  async function copier(bouton) {
    const t = bouton.dataset.copier;
    try { await navigator.clipboard.writeText(t); }
    catch (_) {   // presse-papiers refusé : on montre le lien à copier à la main
      if (window.oldaMessages?.demander) window.oldaMessages.demander({ titre: 'Le lien du client', champs: [{ nom: 'lien', label: 'Lien', valeur: t }], ok: 'Fermer' });
      return;
    }
    bouton.classList.add('ofi-copie');
    bouton.innerHTML = svg(I.valide);
    setTimeout(() => { bouton.classList.remove('ofi-copie'); bouton.innerHTML = svg(I.copier); }, 1500);
  }
  function ouvrirParDefaut(url) {
    if (window.oldaOuvrir) return window.oldaOuvrir(url);
    try { if (new URL(url).origin === location.origin) { location.assign(url); return; } } catch (_) { return; }
    window.open(url, '_blank', 'noopener');
  }
  // LE CLIENT (27/11/2026, Charlie : « quand je clique sur le client ou le projet, ça ferme la recherche ») :
  // sa page dans BAT Studio (?client=) s'il a du textile, sinon Trotec Maker. Ouvrir ferme la recherche (opts.fermer).
  function urlClient(f) {
    const t = f.textile.find((l) => l.ouvrir), g = f.trotec.find((l) => l.ouvrir && /\/\?cmd=/.test(l.ouvrir));
    try {
      if (t) { const u = new URL(t.ouvrir); return `${u.origin}/?client=${encodeURIComponent(f.client)}`; }
      if (g) { const u = new URL(g.ouvrir); return `${u.origin}/?q=${encodeURIComponent(f.client)}`; }
    } catch (_) {}
    return '';
  }
  const ficheDe = (el) => (clients || []).find((f) => f.cle === el.closest('[data-cle]')?.dataset.cle);

  // SUPPRIMER (27/11/2026, Charlie : « supprimer définitivement un client, ou uniquement son projet, via une croix ») :
  // la croix, le clic droit ou la sélection multiple (selection.js, 07/12/2026) — toujours après la confirmation,
  // puis BAT Studio /api/clients/supprimer (textile, stock, et le Trotec chez Trotec Maker), un élément après l'autre.
  // La fiche se redessine tout de suite ; une erreur remet tout.
  async function demander(o) {
    if (window.oldaMessages?.confirmer) return window.oldaMessages.confirmer(o);
    return window.confirm(`${o.titre}\n\n${o.texte}`);   // charte-ok : secours si messages.js n'a pas chargé
  }
  function dire(texte, erreur) {
    if (window.oldaMessages?.toast) window.oldaMessages.toast(texte, { erreur });
    else if (erreur) window.alert(texte);   // charte-ok : secours si messages.js n'a pas chargé
  }
  // L'identifiant d'un élément pour la sélection : « k|<client> » (une fiche), « l|<client>|<côté>|<id>|<projet> » (une ligne).
  function idSel(n) {
    const f = n.closest('.ofi-fiche')?.dataset.cle;
    if (!f) return '';
    return n.classList.contains('ofi-fiche') ? `k|${f}` : n.dataset.sel ? `l|${f}|${n.dataset.sel}` : '';
  }
  function lire(id) {
    const [sorte, cle, cote, lid, ...reste] = id.split('|');
    const f = (clients || []).find((x) => x.cle === cle);
    if (!f) return null;
    if (sorte === 'k') return { f };
    const projet = reste.join('|');
    const l = (f[cote] || []).find((x) => (cote === 'trotec' ? x.id === lid : x.projet === projet));
    return { f, cote, id: lid, projet, l };
  }
  async function supprimerIds(ids, conteneur) {
    const cibles = ids.map(lire).filter(Boolean);
    const entiers = new Set(cibles.filter((c) => !c.cote).map((c) => c.f.cle));
    const demandes = cibles.filter((c) => !c.cote || !entiers.has(c.f.cle))   // un client supprimé emporte ses projets
      .map((c) => ({ c, corps: !c.cote ? { client: c.f.client } : c.cote === 'trotec' ? { client: c.f.client, trotec: c.id } : { client: c.f.client, projet: c.projet } }));
    // Tout de suite à l'écran ; le serveur suit.
    const avant = clients;
    const reste = (x, cote) => x[cote].filter((l) => !demandes.some(({ c }) => c.f.cle === x.cle && c.cote === cote && (cote === 'trotec' ? l.id === c.id : l.projet === c.projet)));
    clients = clients.filter((x) => !entiers.has(x.cle)).map((x) => ({ ...x, textile: reste(x, 'textile'), trotec: reste(x, 'trotec') }))
      .filter((x) => x.textile.length + x.trotec.length);
    for (const g of abonnes) g();
    try {
      for (const { corps } of demandes) {
        const r = await fetch(API + '/api/clients/supprimer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
        conteneur.__apresSuppression?.(j);
      }
    } catch (e) {
      clients = avant;
      for (const g of abonnes) g();
      throw e;
    } finally { charger(true); }
  }
  function definitif(ids) {
    const cibles = ids.map(lire).filter(Boolean), k = cibles.filter((c) => !c.cote);
    const n = k.reduce((t, c) => t + c.f.textile.length + c.f.trotec.length, 0);
    if (k.length && k.length === cibles.length) return `${k.length > 1 ? 'Ces clients et leurs' : 'Le client et ' + (n > 1 ? 'ses' : 'son')} ${n > 1 ? n + ' projets' : 'projet'} (textile et Trotec) sont supprimés définitivement, pour tout le monde. Les liens déjà envoyés ne mèneront plus à rien.`;
    if (k.length) return 'Les clients cochés partent avec tous leurs projets, les projets cochés seuls. C’est définitif, pour tout le monde : les liens déjà envoyés ne mèneront plus à rien.';
    return `${cibles.length > 1 ? 'Ces projets sont supprimés' : 'Ce projet est supprimé'} définitivement, pour tout le monde. ${cibles.length > 1 ? 'Leurs liens déjà envoyés' : 'Son lien déjà envoyé'} ne ${cibles.length > 1 ? 'mèneront' : 'mènera'} plus à rien.`;
  }
  // ARCHIVER (07/12/2026, Charlie : « Archiver partout ») : le textile seulement (BAT Studio /api/clients/archiver) —
  // un client archive tous ses BAT textile, une ligne son projet. Réversible : « Annuler », ou les Archives de BAT Studio.
  // Le Trotec ne s'archive pas (Trotec Maker ne sait pas le faire) : pas d'« Archiver » sur ses lignes.
  const archives = new Map();   // id → la demande, gardée pour « Annuler » (l'élément a quitté la fiche)
  const corpsArchive = (c) => (!c.cote ? { client: c.f.client } : { client: c.f.client, projet: c.projet });
  const archivable = (id) => { const c = lire(id); return !!c && (c.cote ? c.cote === 'textile' : c.f.textile.length > 0); };
  async function archiverIds(ids, conteneur, oui) {
    const demandes = oui ? ids.map((id) => [id, lire(id)]).filter(([id, c]) => c && archivable(id)).map(([id, c]) => [id, corpsArchive(c)])
      : ids.filter((id) => archives.has(id)).map((id) => [id, archives.get(id)]);
    if (!demandes.length) return;
    const avant = clients;
    if (oui) {   // tout de suite à l'écran : le textile archivé quitte la fiche
      const parti = (x, l) => demandes.some(([, d]) => cle(d.client) === cle(x.client) && (d.projet === undefined || d.projet === l.projet));
      clients = clients.map((x) => ({ ...x, textile: x.textile.filter((l) => !parti(x, l)) })).filter((x) => x.textile.length + x.trotec.length);
      for (const g of abonnes) g();
    }
    try {
      for (const [id, corps] of demandes) {
        const r = await fetch(API + '/api/clients/archiver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...corps, archive: oui }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
        if (oui) archives.set(id, corps); else archives.delete(id);
        conteneur.__apresArchivage?.(j);
      }
    } catch (e) {
      if (oui) { clients = avant; for (const g of abonnes) g(); }
      throw e;
    } finally { charger(true); }
  }

  // Sans selection.js (pas encore chargé) : la croix garde sa confirmation à elle.
  async function supprimerSeul(bouton, conteneur) {
    const n = bouton.closest('.ofi-ligne') || bouton.closest('.ofi-fiche');
    const id = n && idSel(n), c = id && lire(id);
    if (!c) return;
    if (conteneur.__sel) return conteneur.__sel.supprimer([id]);
    const ok = await demander({ titre: `Supprimer « ${c.cote ? c.projet : c.f.client} » ?`, texte: 'Êtes-vous sûr ?\n' + definitif([id]), ok: 'Supprimer', danger: true });
    if (!ok) return;
    try { await supprimerIds([id], conteneur); dire(`« ${c.cote ? c.projet : c.f.client} » supprimé.`); }
    catch (e) { dire(`Rien n'a été supprimé : ${e.message}`, true); }
  }

  // LE MENU ET LA SÉLECTION COMMUNS (selection.js, 07/12/2026) : clic droit sur un client ou un projet, ⌘/Maj + clic
  // pour en cocher plusieurs, Supprimer (avec confirmation) pour tous. Chargé d'ici s'il manque (BAT Studio, Trotec Maker).
  function selection() {
    if (window.oldaSelection) return Promise.resolve(window.oldaSelection);
    if (!selection.p) selection.p = new Promise((ok) => {
      const s = document.createElement('script');
      s.src = new URL('selection.js', (script && script.src) || location.href).href;
      s.onload = () => ok(window.oldaSelection || null); s.onerror = () => ok(null);
      document.head.appendChild(s);
    });
    return selection.p;
  }
  function brancherSelection(conteneur) {
    selection().then((S) => {
      if (!S || conteneur.__sel) return;
      conteneur.__sel = S.liste(conteneur, {
        items: '.ofi-fiche, .ofi-ligne', id: idSel,
        nom: (id) => { const c = lire(id); return c ? (c.cote ? c.projet : c.f.client) : ''; },
        mot: (ids) => (ids.every((x) => x.startsWith('k|')) ? { un: 'client', plusieurs: 'clients' }
          : ids.every((x) => x.startsWith('l|')) ? { un: 'projet', plusieurs: 'projets' } : null),
        actions: (ids) => {
          if (ids.length > 1) return [];
          const c = lire(ids[0]); if (!c) return [];
          if (!c.cote) {
            const u = urlClient(c.f);
            return u ? [{ label: 'Ouvrir le client', fn: () => { conteneur.__fermer?.(); if (conteneur.__ouvrirClient) conteneur.__ouvrirClient(c.f); else ouvrirParDefaut(u); } }] : [];
          }
          const l = c.l || {}, out = [];
          if (sur(l.ouvrir)) out.push({ label: 'Ouvrir', fn: () => { conteneur.__fermer?.(); (conteneur.__ouvrir || ouvrirParDefaut)(l.ouvrir); } });
          if (sur(l.lien)) out.push({ label: 'Copier le lien envoyé au client', fn: () => navigator.clipboard.writeText(l.lien).then(() => dire('Lien copié.'), () => dire('Le presse-papiers est refusé.', true)) });
          return out;
        },
        archivable,
        archiver: (ids) => archiverIds(ids, conteneur, true),
        desarchiver: (ids) => archiverIds(ids, conteneur, false),
        supprimer: (ids) => supprimerIds(ids, conteneur),
        definitif,
      });
    });
  }

  function brancher(conteneur) {
    if (conteneur.__ofi) return;
    conteneur.__ofi = true;
    brancherSelection(conteneur);
    conteneur.addEventListener('click', (e) => {
      const c = e.target.closest('[data-copier]');
      if (c) { e.preventDefault(); copier(c); return; }
      const s = e.target.closest('[data-suppr]');
      if (s) { e.preventDefault(); supprimerSeul(s, conteneur); return; }
      const p = e.target.closest('[data-plus]');
      if (p) { p.previousElementSibling.hidden = false; p.remove(); return; }
      const n = e.target.closest('[data-client]');
      if (n) {
        const f = ficheDe(n);
        if (!f) return;
        conteneur.__fermer?.();
        if (conteneur.__ouvrirClient) conteneur.__ouvrirClient(f); else { const u = urlClient(f); if (u) ouvrirParDefaut(u); }
        return;
      }
      const a = e.target.closest('a[data-ouvrir]');
      if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); conteneur.__fermer?.(); (conteneur.__ouvrir || ouvrirParDefaut)(a.href); }
    });
  }

  const MAX_CLIENTS = 5;
  function rendre(conteneur, q, opts = {}) {
    styler();
    brancher(conteneur);
    // Les gestes propres à l'appli : ouvrir un projet ou un client chez elle, fermer sa recherche, relire après une suppression.
    for (const k of ['ouvrir', 'ouvrirClient', 'fermer', 'apresSuppression', 'apresArchivage']) if (opts[k]) conteneur['__' + k] = opts[k];
    const dessiner = () => {
      const trouves = chercher(q).slice(0, opts.max || MAX_CLIENTS);
      conteneur.innerHTML = trouves.length ? `<div class="ofi">${trouves.map(fiche).join('')}</div>`
        : compact(q).length >= 2 && !clients ? '<p class="ofi-attente">Chargement des clients…</p>' : '';
      return trouves.length;
    };
    // Les données changent (relues) : la même recherche se redessine, si elle est toujours là.
    if (conteneur.__ofiAbo) abonnes.delete(conteneur.__ofiAbo);
    conteneur.__ofiAbo = () => { if (conteneur.isConnected && conteneur.__ofiQ === q) dessiner(); };
    conteneur.__ofiQ = q;
    abonnes.add(conteneur.__ofiAbo);
    if (compact(q).length >= 2) charger();
    return dessiner();
  }

  // ---- le champ du Dashboard : la fiche s'ouvre dessous, par-dessus le reste ----
  // opts.appli() (30/11/2026) : l'appli ouverte qui prend la frappe ({ chercher(q), touche(e) }), ou rien —
  // alors c'est la recherche des clients.
  function barre(hote, opts = {}) {
    styler();
    hote.classList.add('ofi-barre');
    hote.innerHTML = `<label class="ofi-champ">${svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}
      <input type="search" placeholder="Chercher un client" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Chercher un client"></label>
      <div class="ofi-panneau" hidden></div>`;
    const champ = hote.querySelector('input'), panneau = hote.querySelector('.ofi-panneau');
    const appli = () => (opts.appli ? opts.appli() : null);
    champ.addEventListener('keydown', (e) => {
      const a = appli();
      if (!a || e.isComposing || !/^(ArrowUp|ArrowDown|Enter)$/.test(e.key)) return;
      e.preventDefault(); a.touche(e.key);
    });
    const maj = () => {
      const q = champ.value, a = appli();
      if (a) { panneau.hidden = true; a.chercher(q); return; }
      const n = rendre(panneau, q, { max: 4, fermer: () => { champ.value = ''; panneau.hidden = true; champ.blur(); } });
      panneau.hidden = compact(q).length < 2;
      if (!n && !panneau.hidden && clients) panneau.innerHTML = '<p class="ofi-attente">Aucun client à ce nom.</p>';
    };
    champ.addEventListener('input', maj);
    champ.addEventListener('focus', () => { if (appli()) return; charger(); if (champ.value) maj(); });
    champ.addEventListener('keydown', (e) => { if (e.key === 'Escape') { champ.value = ''; maj(); champ.blur(); } });
    // Un clic ailleurs la ferme — pas celui de la fenêtre de confirmation (messages.js) ouverte par une croix.
    document.addEventListener('pointerdown', (e) => { if (!hote.contains(e.target) && !e.target.closest?.('dialog, .msg-ecran, .msg-flottant, olda-messages, olda-selection')) panneau.hidden = true; });
    abonnes.add(() => { if (!panneau.hidden && !appli()) maj(); });
    return champ;
  }

  let style = null;
  function styler() {
    if (style) return;
    style = document.createElement('style');
    style.id = 'olda-fiches';
    style.textContent = `
.ofi{display:flex;flex-direction:column;gap:12px;font-family:var(--font,Inter,system-ui,sans-serif);color:var(--ink,#202930)}
.ofi-fiche{background:var(--surface,#fff);border:1px solid var(--line-soft,#e4e9ed);border-radius:var(--radius-champ,12px);padding:14px 16px 6px}
.ofi-fiche header{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.ofi-nom{margin:0;padding:6px 8px;margin-left:-8px;min-height:44px;border:0;border-radius:var(--radius-champ,12px);background:none;font:inherit;font-size:var(--fs-texte, 16px);font-weight:600;line-height:1.3;color:inherit;text-align:left;overflow-wrap:anywhere;cursor:pointer}
.ofi-nom:hover{background:var(--hover,rgba(74,98,116,.07))}
.ofi-nom:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}
.ofi-suppr:hover{color:var(--danger,#c5221f);background:var(--danger-bg,#fce8e6)}
.ofi-fiche header .ofi-suppr{margin-right:-10px}
.ofi-fiche header small{margin-left:auto;color:var(--muted,#4e5d69);font-size:var(--fs-note, 14px);white-space:nowrap}
.ofi-ok{display:inline-flex;width:22px;height:22px;border-radius:50%;background:var(--ok,#137333);color:#fff;align-items:center;justify-content:center;flex:none}
.ofi-ok svg{width:14px;height:14px;stroke:currentColor;stroke-width:3;fill:none;stroke-linecap:round;stroke-linejoin:round}
.ofi-demande{display:flex;flex-direction:column;gap:6px;margin:6px 0 8px;padding:12px 14px;border-radius:var(--radius-champ,12px);background:var(--danger-bg,#fce8e6);border:1px solid var(--danger-line,#f4b6b0)}
.ofi-dem-tete{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;color:var(--danger,#c5221f)}
.ofi-dem-tete svg{width:18px;height:18px;flex:none;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.ofi-dem-tete b{font-size:var(--fs-note, 14px);font-weight:600}
.ofi-dem-tete small{font-size:var(--fs-note, 14px);color:var(--muted,#4e5d69)}
.ofi-demande p{margin:0;font-size:var(--fs-texte, 16px);line-height:1.45;color:var(--ink,#202930);white-space:pre-line;overflow-wrap:anywhere}
.ofi-demande p span{display:block;font-size:var(--fs-mini, 12px);font-weight:600;color:var(--muted,#4e5d69)}
.ofi-refaire{align-self:flex-start;display:inline-flex;align-items:center;min-height:44px;margin-top:2px;padding:0 18px;border-radius:var(--pilule, 999px);background:var(--duck,#4a6274);color:#fff;font-size:var(--fs-note, 14px);font-weight:600;text-decoration:none}
.ofi-refaire:hover{filter:brightness(1.1)}
.ofi-refaire:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}
.ofi-sec h3{margin:10px 0 0;font-size:var(--fs-mini, 12px);font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--faint,#63717d)}
.ofi-ligne{display:flex;align-items:center;gap:10px;min-height:52px;padding:4px 0;border-top:1px solid var(--line-soft,#e4e9ed)}
.ofi-sec h3+.ofi-ligne{border-top:0}
.ofi-ic{flex:none;display:inline-flex;width:20px;justify-content:center;color:var(--faint,#63717d)}
.ofi-ic svg{width:18px;height:18px;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.ofi-ligne[data-etat=valide] .ofi-ic{color:var(--ok,#137333)}
.ofi-ligne[data-etat=attente] .ofi-ic{color:var(--warn,#b45309)}
.ofi-ligne[data-etat=modif] .ofi-ic{color:var(--danger,#c5221f)}
.ofi-txt{flex:1;min-width:0;display:flex;flex-direction:column}
.ofi-txt b{font-weight:600;font-size:var(--fs-note, 14px);overflow-wrap:anywhere}
.ofi-txt small{font-size:var(--fs-note, 14px);color:var(--muted,#4e5d69);overflow-wrap:anywhere}
.ofi-pil{flex:none;font-size:var(--fs-mini, 12px);font-weight:600;padding:3px 10px;border-radius:var(--pilule, 999px);white-space:nowrap;background:var(--duck-voile,rgba(74,98,116,.08));color:var(--muted,#4e5d69)}
.ofi-ligne[data-etat=valide] .ofi-pil{background:var(--ok-bg,#e6f4ea);color:var(--ok,#137333)}
.ofi-ligne[data-etat=attente] .ofi-pil{background:var(--warn-bg,#fdf3e5);color:var(--warn,#b45309)}
.ofi-ligne[data-etat=modif] .ofi-pil{background:var(--danger-bg,#fce8e6);color:var(--danger,#c5221f)}
.ofi-bt{flex:none;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:var(--radius-champ,12px);background:transparent;color:var(--muted,#4e5d69);cursor:pointer;text-decoration:none}
.ofi-bt:hover{background:var(--hover,rgba(74,98,116,.07));color:var(--ink,#202930)}
.ofi-bt:focus-visible{outline:none;box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45))}
.ofi-bt svg{width:18px;height:18px;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.ofi-bt.ofi-copie{color:var(--ok,#137333)}
.ofi-vide{visibility:hidden;cursor:default}
.ofi-plus{display:block;width:100%;min-height:44px;border:0;border-top:1px solid var(--line-soft,#e4e9ed);background:none;color:var(--muted,#4e5d69);font:inherit;font-size:var(--fs-note, 14px);cursor:pointer}
.ofi-plus:hover{color:var(--ink,#202930)}
.ofi-attente{margin:8px 4px;color:var(--muted,#4e5d69);font-size:var(--fs-note, 14px)}
.ofi-barre{position:relative;font-family:var(--font,Inter,system-ui,sans-serif)}
.ofi-champ{display:flex;align-items:center;gap:10px;height:48px;padding:0 16px;border-radius:var(--pilule, 999px);background:var(--glass-strong,rgba(255,255,255,.78));border:1px solid var(--card-border,rgba(255,255,255,.7));box-shadow:var(--shadow);cursor:text}
.ofi-champ:focus-within{box-shadow:var(--ring,0 0 0 3px rgba(107,129,145,.45)),var(--shadow)}
.ofi-champ svg{width:18px;height:18px;flex:none;stroke:var(--faint,#63717d);stroke-width:2;fill:none;stroke-linecap:round}
.ofi-champ input{flex:1;min-width:0;border:0;background:none;outline:none;font:inherit;font-size:var(--fs-texte, 16px);color:var(--ink,#202930)}
.ofi-panneau{position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:40;max-height:min(70vh,720px);overflow:auto;overscroll-behavior:contain;padding:10px;border-radius:var(--radius,22px);background:var(--glass-strong,rgba(255,255,255,.92));-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border:1px solid var(--card-border,rgba(255,255,255,.7));box-shadow:var(--shadow-pop,0 24px 60px rgba(32,41,48,.28))}
@media (max-width:520px){.ofi-pil{display:none}}
`;
    document.head.appendChild(style);
  }

  window.oldaFiches = { rendre, barre, precharger: () => charger(), chercher };
})();
