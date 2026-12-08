/* LA PAGE NOTIFICATIONS (ex-Suivi, 06/12/2026) — chaque consigne porte ses boutons : on répond en un clic, sans chercher.
 * Ce qu'on vient de faire part tout de suite (on n'attend pas BAT Studio), puis la relève confirme.
 * Sur chaque carte, d'un clic : « Terminé » (la bulle du projet passe en Terminé), archiver, supprimer.
 * Le reste au clic droit (ou « ⋯ ») : répondre, copier, déplacer le projet vers une section du planning — le menu et la
 * sélection multiple communs (selection.js) : ⌘/Maj + clic coche plusieurs cartes, Archiver / Supprimer agit sur toutes.
 * LE CENTRE DE CONTRÔLE (07/12/2026, Charlie : « supprimé ou archivé : partout et pour tout le monde, en temps réel, Planning compris ») :
 * archiver / supprimer valent pour TOUTE l'équipe et ne reviennent plus (BAT Studio, server/controle.mjs). Un projet et un élément
 * « À régler » emportent leur bulle du planning (Archives, ou supprimée) ; « Annuler » la ramène dans sa section. « À régler » : ce que
 * la bascule depuis l'ancien système a laissé — commandes en double, dossiers sans téléphone, sans prix (server/consignes.mjs aRegler).
 * Les données et la voix : consignes.js ; la logique (qui, quoi, quand) : BAT Studio, server/consignes.mjs.
 */
(() => {
  const C = window.oldaConsignes;
  const $ = s => document.querySelector(s);
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const toast = (t, o) => window.oldaMessages?.toast(t, o);
  const myolda = /\.myolda\.com$/.test(location.hostname);
  const PLANNING = myolda ? 'https://planning.myolda.com/' : 'https://planning-olda.dockbear.workers.dev/';
  const GABARITS = myolda ? 'https://laser.myolda.com/' : 'https://gabarits-laser.dockbear.workers.dev/';
  const PLANCHE = 'http://127.0.0.1:47831/bat';   // Fast White, sur le poste de Charlie
  const ETAPES = ['Envoyé', 'Modif', 'Validé', 'Payé', 'Production', 'Terminé'];
  const partis = new Set();   // ce qu'on vient de faire : caché jusqu'à ce que la relève le confirme
  const masques = new Map();  // clé → la liste qu'elle vient de quitter ('vue' | 'archives') : cachée jusqu'à ce que la relève le confirme
  const registre = new Map(); // clé → { c } (une consigne) ou { p } (un projet), refait à chaque dessin : ce que vise le clic droit
  let mode = 'faire';         // 'faire' | 'archives'
  const CLE_OK = /^[cpb]:[\w-]{1,64}$/;   // ce que BAT Studio accepte de ranger (server/consignes.mjs CLE_VUE) ; b: une bulle « À régler »

  const qui = () => C.moi();
  const api = (chemin, corps) => fetch(C.BAT_API + chemin, corps === undefined ? { method: 'POST' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Réseau indisponible, réessaie.'), { statut: r.status, faits: Array.isArray(j.faits) ? j.faits : [] }); return j; });
  // Un lien ne s'ouvre que vers un site OLDA (myolda.com, nos workers, BAT Studio, ici) : jamais ailleurs.
  const ORIGINES = new Set([location.origin, new URL(C.BAT).origin]);
  const sitOlda = u => (u.protocol === 'https:' && /(^|\.)(myolda\.com|dockbear\.workers\.dev)$/.test(u.hostname)) || ORIGINES.has(u.origin);
  const ouvrirLien = url => {
    let u; try { u = new URL(url, location.href); } catch (_) { return; }
    if (!sitOlda(u)) return toast('Ce lien ne mène pas à un site OLDA : je ne l’ouvre pas.', { erreur: true });
    if (window.oldaOuvrir) return window.oldaOuvrir(u.href);
    window.open(u.href, 'olda-' + u.host.replace(/[^\w-]/g, '-'));
  };
  const ouvrirBat = lien => { let u; try { u = new URL(lien || '/', C.BAT + '/'); } catch (_) { return; } u.searchParams.set('poste', qui()); ouvrirLien(u.href); };

  // Quand : « il y a 12 min », « il y a 3 h », « hier », « lundi ».
  function ilYa(iso){
    const ms = Date.now() - Date.parse(iso); if (!(ms >= 0)) return '';
    const min = Math.round(ms / 60000);
    if (min < 1) return 'à l’instant';
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60); if (h < 24) return `il y a ${h} h`;
    const j = Math.round(h / 24); if (j === 1) return 'hier';
    if (j < 7) return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long' });
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }

  // --- Les réponses de chaque consigne : [{ label, fn, garde }] ; `garde` : la consigne reste (on a seulement ouvert).
  const lu = c => api(`/api/notifs/${encodeURIComponent(c.id)}/lu`);
  async function copier(texte){
    try { await navigator.clipboard.writeText(texte); }
    catch (_) { const t = el('textarea'); t.value = texte; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw new Error('Copie refusée par le navigateur.'); }
  }
  async function payer(c, paye){
    try { await api(`/api/suivi/${encodeURIComponent(c.projetId)}/paiement`, { paye, qui: qui() }); }
    catch (e) { if (e.statut !== 404) throw e; }   // 404 : déjà réglé ailleurs
    await lu(c);
    return paye ? (/mix/.test(c.projetId) ? 'Payé : la commande mix part en production.' : 'Payé : Julien est prévenu, cotes à prendre.') : 'Noté. Je te le redemande demain matin.';
  }
  async function envoyerPrt(c){
    if (c.carte) ouvrirLien(`${PLANCHE}?id=${encodeURIComponent(c.carte.id)}&zone=${encodeURIComponent(c.carte.zone)}&auto=1`);   // dans le clic : sinon le navigateur bloque la fenêtre
    await api(`/api/notifs/${encodeURIComponent(c.id)}/envoi`);
    return 'Parti à la Planche. Si le PRT n’arrive pas dans 20 min, je te le redis.';
  }
  // LE MESSAGE AU CLIENT, PRÊT (06/12/2026, Charlie : « automatiser l'envoi par WhatsApp de ce qu'on doit envoyer aux clients ») :
  // BAT Studio l'écrit (server/consignes.mjs messageClient), WhatsApp s'ouvre avec, on choisit le client et on envoie.
  const whatsapp = c => ({ label: 'WhatsApp', garde: true, fn: () => { window.open('https://wa.me/?text=' + encodeURIComponent(c.whatsapp), '_blank', 'noopener'); } });
  function reponses(c){
    const fait = (label = 'C’est fait', mot = 'C’est noté.') => ({ label, fn: async () => { await lu(c); return mot; } });
    const wa = c.whatsapp ? [whatsapp(c)] : [];
    const prendre = c.partage && !c.enCharge ? [{ label: 'Je m’en occupe', garde: true, fn: async () => {
      await api(`/api/consignes/${encodeURIComponent(c.id)}/prendre?qui=${encodeURIComponent(qui())}`);
      c.enCharge = { par: qui() }; return 'C’est à toi : les autres le savent.';
    } }] : [];
    switch (c.type) {
      case 'bat-paiement': return [{ label: 'Oui, payé', fn: () => payer(c, true) }, { label: 'Pas encore', fn: () => payer(c, false) }];
      case 'bat-production': return [{ label: 'Oui, en production', fn: () => payer(c, true) }, { label: 'Pas encore', fn: () => payer(c, false) }];
      case 'bat-note': return [...prendre, { label: 'Ouvrir le BAT', garde: true, fn: () => { ouvrirBat(c.projetId ? `/?projet=${encodeURIComponent(c.projetId)}` : c.lien); } }, fait('BAT refait', 'Bien. Renvoie-le au client : je préviens les autres.')];
      case 'devis-note': return [...prendre, fait('Répondu')];
      case 'bat-relance': case 'bat-pret': return [...wa,
        fait(c.type === 'bat-pret' ? 'Envoyé au client' : 'Client relancé', c.type === 'bat-pret' ? 'Envoyé. Je te dis quand le client répond.' : 'C’est noté.'),
        ...(c.copie ? [{ label: 'Copier le lien', garde: true, copie: true, fn: async () => { await copier(c.copie); return 'Lien copié : colle-le dans WhatsApp.'; } }] : [])];
      case 'bat-valide': return [{ label: 'Prendre les cotes', garde: true, fn: () => { ouvrirLien(`${PLANNING}?cotes=${encodeURIComponent(c.projetId)}`); } }];
      case 'prt-imprimer': return c.carte ? [{ label: c.rate ? 'Renvoyer' : 'Lancer la production', fn: () => envoyerPrt(c) }] : [fait('Vu')];
      case 'mix-valide': return [{ label: 'Créer le PRT', garde: true, fn: () => { ouvrirBat(c.lien); } }, fait()];
      case 'mix-note': return [{ label: 'Refaire la commande', garde: true, fn: () => { ouvrirBat(c.lien); } }, fait()];
      case 'presse-fini': return [...wa, { label: 'Client prévenu', fn: async () => {
        if (c.carte?.id) await api(`/api/suivi/${encodeURIComponent(c.carte.id)}/prevenu`);
        await lu(c); return 'Parfait : la commande part aux archives.';
      } }];
      case 'laser-valide': return [{ label: 'Ouvrir Trotec Maker', garde: true, fn: () => { ouvrirLien(GABARITS); } }, fait('Vu')];
      case 'laser-note': return [{ label: 'Refaire le BAT', garde: true, fn: () => { ouvrirLien(GABARITS); } }, fait()];
      case 'chiffrage-trotec': return [...wa, fait('Envoyé au client'), ...(c.lien ? [{ label: 'Ouvrir le chiffrage', garde: true, fn: () => { ouvrirLien(c.lien); } }] : [])];
      // Le devis validé : l'auteur crée le BAT (la bulle du devis le règle toute seule quand il est fait) ; Mélina, elle, le sait.
      case 'devis-valide': return c.sorte === 'info' ? [fait('Vu')] : [{ label: 'Créer le BAT', garde: true, fn: () => { ouvrirBat('/'); } }, { label: 'Voir le planning', garde: true, fn: () => { ouvrirLien(PLANNING); } }];
      case 'devis-refuse': return [fait('Vu')];
      case 'bat-demande': return [{ label: 'Ouvrir le BAT', garde: true, fn: () => { ouvrirBat(c.lien || '/'); } }, fait('BAT fait', 'Bien : Mélina reçoit le lien dès que tu le crées.')];
      case 'tache': return [{ label: 'C’est fait', fn: async () => {
        await api(`/api/taches/${encodeURIComponent(c.tacheId)}/fait?qui=${encodeURIComponent(qui())}`, { fait: true });
        return `Bravo ! ${C.NOMS[c.de] || 'Loïc'} est prévenu.`;
      } }];
      default: return [fait('Vu')];
    }
  }

  // Une réponse (bouton de la carte ou ligne du menu) : la consigne part tout de suite si c'est fini, la relève confirme.
  // MOINS DE MESSAGES (06/12/2026, Charlie : « les bulles noires à chaque action, beaucoup trop ») : une réponse ne dit plus rien,
  // la carte qui part suffit. Un lien copié le dit sur son bouton. Restent : les erreurs, « Annuler » après archiver / supprimer.
  async function repondre(c, a, li, bouton){
    const boutons = () => li?.querySelectorAll('.sv-actions button') || [];
    boutons().forEach(x => { x.disabled = true; });
    try {
      await a.fn();
      if (!a.garde) { partis.add(c.id); li?.classList.add('sv-part'); setTimeout(peindre, 250); }
      else boutons().forEach(x => { x.disabled = false; });
      if (a.copie && bouton) { bouton.textContent = 'Copié'; setTimeout(() => { bouton.textContent = a.label; }, 1600); }
      if (!a.garde || c.enCharge) C.relever().then(peindre);
    } catch (e) {
      boutons().forEach(x => { x.disabled = false; });
      toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true });
    }
  }

  // Le « ⋯ » de chaque carte : le même menu que le clic droit (le clic droit ne se devine pas).
  function rondMenu(nom){
    const b = el('button', 'olda-rond sv-rond'); b.type = 'button';
    b.setAttribute('aria-label', `Plus d’actions : ${nom}`); b.title = 'Plus d’actions';
    b.setAttribute('aria-haspopup', 'menu');
    b.innerHTML = '<span class="olda-i olda-i--menu" aria-hidden="true"></span>';
    b.addEventListener('click', () => { const r = b.getBoundingClientRect(), n = b.closest('[data-cle]'); selDe(n.dataset.cle).ouvrirMenu(n, { x: r.right, y: r.bottom + 4, droite: true, source: b }); });
    return b;
  }

  // UNE CARTE ÉPURÉE (06/12/2026, Charlie : « juste les infos de base du projet et ce qui est à faire ») :
  // le client et le projet, ce qu'il y a à faire en deux ou trois mots, la note du client s'il y en a une, deux boutons au plus
  // (le reste est au clic droit). La phrase entière reste dans « Copier le message » et dans la voix du Dashboard.
  // DES DÉCISIONS, PAS DES QUESTIONS OUVERTES (06/12/2026) : ce qui est prêt est dit, il ne reste qu'à valider d'un clic.
  const A_FAIRE = {
    'bat-note': 'Modifier le BAT', 'devis-note': 'Répondre sur le devis', 'bat-valide': 'Prendre les cotes',
    'bat-paiement': 'BAT validé : a-t-il payé ?', 'bat-production': 'BAT validé : lancer en production ?',
    'chiffrage-trotec': 'Chiffrage prêt : l’envoyer au client', 'chiffrage-a-valider': 'Valider le prix',
    'bat-pret': 'BAT prêt : l’envoyer au client', 'bat-demande': 'Faire le BAT', 'bat-relance': 'Pas de réponse : relancer le client',
    'prt-imprimer': 'Cotes prises : lancer la production', 'presse-fini': 'Terminé : prévenir le client',
    'mix-valide': 'Mix validé : créer le PRT', 'mix-note': 'Refaire la commande mix',
    'laser-valide': 'BAT laser validé : lancer la gravure', 'laser-note': 'Modifier le BAT laser',
    'devis-valide': 'Devis validé : faire le BAT', 'devis-refuse': 'Devis refusé',
  };
  const aFaire = c => c.type === 'prt-imprimer' && /réimprimer/i.test(c.phrase) ? 'Réimprimer des logos'
    : c.type === 'prt-imprimer' && /Réassort/i.test(c.phrase) ? 'Réassort : lancer la production'
    : c.type === 'devis-valide' && c.sorte === 'info' ? `Devis de ${C.NOMS[c.proprio] || 'l’équipe'} validé`
    : A_FAIRE[c.type] || '';
  const NOTE = /-note$/;
  function carte(c, { attente = false, archive = false } = {}){
    const li = el('li', 'sv-c' + (c.enRetard && !archive ? ' sv-retard' : ''));
    li.dataset.id = c.id;
    const cle = `c:${c.id}`;
    const quoi = aFaire(c);
    // Sans client ni action connue (une tâche donnée à la main) : sa phrase, telle quelle.
    const titre = quoi && c.client ? c.client : c.phrase;
    const haut = el('div', 'sv-c-haut'), t = el('p', 'sv-titre', titre);
    if (quoi && c.client && c.projet) t.append(el('span', '', ` · ${c.projet}`));
    haut.append(t);
    if (CLE_OK.test(cle)) { li.dataset.cle = cle; registre.set(cle, { c, attente, archive, li }); haut.append(rondMenu(c.phrase)); }
    li.append(haut);
    const chez = attente && c.chez && c.chez !== qui() ? `Chez ${C.NOMS[c.chez] || c.chez}` : '';
    const mots = [chez, quoi && c.client ? quoi : ''].filter(Boolean).join(' : ');
    if (mots || c.enRetard) {
      const ligne = el('p', 'sv-quoi', mots);
      if (c.enRetard && !archive) ligne.append(el('span', 'sv-tard', (mots ? ' · ' : '') + 'en retard'));
      li.append(ligne);
    }
    const acts = el('div', 'sv-actions');
    if (!attente && !archive) {
      for (const a of reponses(c).slice(0, 2)) {
        const b = el('button', 'olda-btn olda-btn--secondaire olda-btn--compact', a.label); b.type = 'button';
        b.onclick = () => repondre(c, a, li, b);
        acts.append(b);
      }
    }
    const nom = c.client || quoi || c.phrase;
    acts.append(gerer(cle, nom, !attente && !archive && bulleConsigne(c) ? () => terminer(bulleConsigne(c), nom, { c, li }) : null, archive, true));
    if (acts.querySelector('button')) li.append(acts);
    return li;
  }

  function projet(p, { archive = false } = {}){
    if (finis.has(p.projetId) && !p.termine) p = { ...p, termine: true, etape: 6, mot: 'Terminé' };   // « Terminé » cliqué : tout de suite, la relève confirme
    const box = el('article', 'sv-p' + (p.termine ? ' sv-fini' : ''));
    const tete = el('div', 'sv-p-tete'), nom = el('h2', 'sv-p-nom', p.client || 'Client');
    if (p.projet) { nom.append(' '); nom.append(el('span', '', `· ${p.projet}`)); }
    tete.append(nom);
    const cle = `p:${p.projetId}`;
    if (CLE_OK.test(cle)) { box.dataset.cle = cle; registre.set(cle, { p, archive, li: box }); tete.append(rondMenu(`${p.client || 'Client'}${p.projet ? ' · ' + p.projet : ''}`)); }
    const ol = el('ol', 'sv-etapes'); ol.setAttribute('aria-label', `Étape ${p.etape} sur 6`);
    ETAPES.forEach((mot, i) => ol.append(el('li', i + 1 < p.etape ? 'sv-fait' : i + 1 === p.etape ? 'sv-ici' : '')));
    const ou = el('p', 'sv-p-ou');
    if (p.termine) ou.textContent = p.mot || 'Terminé';
    else if (p.chez?.length) ou.textContent = `${p.mot} · attend ${p.chez.map(x => x === qui() ? 'toi' : C.NOMS[x] || x).join(' et ')}`;
    else ou.textContent = p.mot || 'En cours';
    box.append(tete, ol, ou);
    const nomP = p.client || 'Ce projet';
    const acts = el('div', 'sv-actions');
    acts.append(gerer(cle, nomP, !p.termine && !archive && ID_OK.test(p.projetId) ? () => terminer(p.projetId, nomP, { p }) : null, archive));
    box.append(acts);
    return box;
  }

  // Les clés de chaque liste, telles que BAT Studio les donne : un masque tombe dès que sa liste ne l'a plus.
  function clesDe(d){
    const ar = d.archives || {};
    return {
      vue: new Set([...d.maintenant.map(c => `c:${c.id}`), ...d.attente.map(c => `c:${c.id}`), ...(d.projets || []).map(p => `p:${p.projetId}`), ...(d.aRegler || []).map(x => `b:${x.id}`)]),
      archives: new Set([...(ar.consignes || []).map(c => `c:${c.id}`), ...(ar.projets || []).map(p => `p:${p.projetId}`)]),
    };
  }
  const vide = (texte) => el('li', 'sv-vide', texte);

  // --- À RÉGLER : LE CENTRE DE CONTRÔLE (07/12/2026, Charlie : « traiter vite ce que la bascule depuis l'ancien système a laissé ») ---
  // Une bulle en cours du planning par carte, avec ce qui cloche ; Archiver et Supprimer bien visibles, et pour tout un groupe coché.
  const RAISON = { chevauche: 'Commande en double', telephone: 'Sans téléphone', prix: 'Sans prix' };
  function carteRegler(x){
    const cle = `b:${x.id}`;
    const li = el('li', 'sv-c sv-regler');
    const haut = el('div', 'sv-c-haut'), t = el('p', 'sv-titre', x.client || 'Client');
    if (x.projet) t.append(el('span', '', ` · ${x.projet}`));
    haut.append(t);
    li.append(haut);
    const mots = x.raisons.map(r => r === 'chevauche' && x.avec?.length ? `${RAISON[r]} (${x.avec.length + 1} bulles)` : RAISON[r]).filter(Boolean);
    li.append(el('p', 'sv-quoi', mots.join(' · ')));
    if (CLE_OK.test(cle)) {
      li.dataset.cle = cle; registre.set(cle, { b: x, li }); haut.append(rondMenu(`${x.client}${x.projet ? ' · ' + x.projet : ''}`));
      const acts = el('div', 'sv-actions');
      const bouton = (label, fn) => { const b = el('button', 'olda-btn olda-btn--secondaire olda-btn--compact', label); b.type = 'button'; b.onclick = fn; return b; };
      acts.append(bouton('Archiver', () => selMoi.archiver([cle])), bouton('Supprimer', () => selMoi.supprimer([cle])));
      li.append(acts);
    }
    return li;
  }
  function groupeRegler(l){
    if (!l.length) return [];
    const ouvert = sortesOuvertes.has('regler');
    const h = el('li', 'sv-groupe sv-g-regler' + (ouvert ? ' sv-ouvert' : ''));
    h.append(el('span', 'sv-g-nom', 'À régler'), el('span', 'sv-g-n', String(l.length)));
    h.insertAdjacentHTML('beforeend', '<svg class="sv-g-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
    h.setAttribute('role', 'button'); h.tabIndex = 0; h.setAttribute('aria-expanded', String(ouvert));
    h.title = 'Ce que la bascule depuis l’ancien système a laissé : commandes en double, dossiers sans téléphone ou sans prix';
    const bascule = () => { if (sortesOuvertes.has('regler')) sortesOuvertes.delete('regler'); else sortesOuvertes.add('regler'); peindre(); };
    h.addEventListener('click', bascule);
    h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bascule(); } });
    return ouvert ? [h, ...l.map(carteRegler)] : [h];
  }
  // TROIS SORTES (06/12/2026, Charlie : « nous sommes là pour valider, créer le BAT, rentrer les informations prises aux clients ») :
  // la colonne de gauche les range dans cet ordre, puis les tâches de l'équipe, puis ce qui n'est qu'à savoir.
  const SORTES = [['valider', 'À valider'], ['creer', 'À créer'], ['saisir', 'À saisir'], ['tache', 'Tâches'], ['info', 'Pour info']];
  // Les familles sont repliées par défaut (06/12/2026, Charlie) ; celles que l'on ouvre restent ouvertes aux repeints.
  const sortesOuvertes = new Set();
  function parSorte(l){
    const out = [];
    for (const [s, titre] of SORTES) {
      const g = l.filter(c => (c.sorte || (c.type === 'tache' ? 'tache' : 'valider')) === s);
      if (!g.length) continue;
      const ouvert = sortesOuvertes.has(s);
      // Une bulle : le nom de la famille, son nombre dans une pastille, un chevron qui se tourne à l'ouverture.
      const h = el('li', 'sv-groupe' + (ouvert ? ' sv-ouvert' : ''));
      h.append(el('span', 'sv-g-nom', titre), el('span', 'sv-g-n', String(g.length)));
      h.insertAdjacentHTML('beforeend', '<svg class="sv-g-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
      h.setAttribute('role', 'button'); h.tabIndex = 0; h.setAttribute('aria-expanded', String(ouvert));
      const bascule = () => { if (sortesOuvertes.has(s)) sortesOuvertes.delete(s); else sortesOuvertes.add(s); peindre(); };
      h.addEventListener('click', bascule);
      h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bascule(); } });
      out.push(h);
      if (ouvert) out.push(...g.map(c => carte(c)));
    }
    return out;
  }

  // LE TRI DU PLANNING (07/12/2026, Charlie : « si je trie le planning, ça trie aussi mes notifications ») : le planning dit, par le Dashboard,
  // l'ordre où il montre ses bulles et ce qu'on y cherche (localStorage `olda_planning_tri`) ; chaque consigne et chaque projet connaît sa bulle
  // (`bulle`, BAT Studio). On les range dans cet ordre, et une recherche du planning ne laisse que les bulles trouvées.
  // Une recherche vieille de plus de 12 h ne compte plus ; « Tout voir » la met de côté jusqu'à ce que le planning en change.
  const TRI = 'olda_planning_tri';
  let filtreLaisse = '';
  function triPlanning(){
    let t = null; try { t = JSON.parse(localStorage.getItem(TRI) || 'null'); } catch (_) {}
    if (!t || !Array.isArray(t.ordre) || !t.ordre.length) return null;
    const rang = new Map(); t.ordre.forEach((id, i) => { if (!rang.has(id)) rang.set(id, i); });
    const filtre = typeof t.filtre === 'string' && Date.now() - (Number(t.at) || 0) < 12 * 3600e3 ? t.filtre.trim() : '';
    return { rang, filtre: filtre && filtre !== filtreLaisse ? filtre : '', filtreVu: filtre };
  }
  const rangDe = (T, x) => (T && x.bulle && T.rang.has(x.bulle) ? T.rang.get(x.bulle) : Infinity);
  // Stable : à rang égal (ou sans bulle), l'ordre de BAT Studio (le plus pressé) reste.
  const classer = (T, l, avant = () => 0) => (T ? l.map((x, i) => [x, i]).sort((a, b) => avant(a[0]) - avant(b[0]) || (rangDe(T, a[0]) === rangDe(T, b[0]) ? 0 : rangDe(T, a[0]) < rangDe(T, b[0]) ? -1 : 1) || a[1] - b[1]).map(a => a[0]) : l);
  const trouvee = (T, x) => !T?.filtre || T.rang.has(x.bulle);
  function direFiltre(T){
    const n = $('#sv-filtre'); if (!n) return;
    n.hidden = !T?.filtre;
    if (T?.filtre) $('#sv-filtre-t').textContent = `Planning filtré : « ${T.filtre} »`;
  }
  $('#sv-filtre-ok').onclick = () => { filtreLaisse = triPlanning()?.filtreVu || ''; peindre(); };

  function peindre(){
    const d = C.donnees();
    if (!d) return;
    if (menuOuvert()) { repeindre = true; return; }   // un menu ouvert ne disparaît pas sous la souris : on redessine à sa fermeture
    registre.clear();
    const cles = clesDe(d);
    for (const [cle, de] of masques) if (!cles[de].has(cle)) masques.delete(cle);
    const visible = (cle, de) => masques.get(cle) !== de;
    const ar = d.archives || {};
    const arC = (ar.consignes || []).filter(c => visible(`c:${c.id}`, 'archives'));
    const arP = (ar.projets || []).filter(p => visible(`p:${p.projetId}`, 'archives'));
    document.body.classList.toggle('sv-en-archives', mode === 'archives');
    if (mode === 'archives') return peindreArchives(arC, arP);
    $('#sv-t-moi').textContent = 'À faire'; $('#sv-t-projets').textContent = 'Mes projets';
    const T = triPlanning();
    direFiltre(T);
    const tout = d.maintenant.filter(c => !partis.has(c.id) && visible(`c:${c.id}`, 'vue'));
    const moi = classer(T, tout.filter(c => trouvee(T, c)));
    for (const id of partis) if (!d.maintenant.some(c => c.id === id)) partis.delete(id);
    const regler = classer(T, (d.aRegler || []).map(x => ({ ...x, bulle: x.id })).filter(x => visible(`b:${x.id}`, 'vue') && trouvee(T, x)));
    $('#sv-moi').replaceChildren(...groupeRegler(regler), ...parSorte(moi));
    if (!moi.length && !regler.length) $('#sv-moi').replaceChildren(vide(T?.filtre && tout.length ? 'Aucune notification pour cette recherche du planning.' : 'Rien ne t’attend. Je te préviens dès qu’il y a du neuf.'));
    const pr = classer(T, (d.projets || []).filter(p => visible(`p:${p.projetId}`, 'vue') && trouvee(T, p)), p => Number(p.termine));
    $('#sv-projets').replaceChildren(...pr.map(p => projet(p)));
    // Chacun ne suit que les projets qu'il a créés (06/12/2026) : ceux des autres n'arrivent pas ici, seulement leurs bulles du planning.
    if (!pr.length) $('#sv-projets').replaceChildren(el('p', 'sv-vide', qui() === 'julien'
      ? 'Tu ne suis pas de client : tes consignes arrivent à gauche.' : 'Aucun projet en cours. Ceux que tu crées (BAT, devis) apparaîtront ici, du BAT jusqu’à la livraison.'));
    // Ajouter : Mélina et Loïc demandent un BAT à Charlie ; Julien redemande des logos déjà produits.
    const a = $('#sv-ajouter');
    a.hidden = !['melina', 'loic', 'julien'].includes(qui());
    $('#sv-ajouter-t').textContent = qui() === 'julien' ? 'Demander une réimpression' : 'Demander un BAT à Charlie';
    document.title = tout.length ? `(${tout.length}) Notifications · OLDA` : 'Notifications · OLDA';
  }

  // LES ARCHIVES : ce que j'ai rangé, chacun à sa place (mes consignes à gauche, mes projets au centre, celles des autres à droite).
  function peindreArchives(arC, arP){
    $('#sv-t-moi').textContent = 'À faire · archives'; $('#sv-t-projets').textContent = 'Projets archivés';
    $('#sv-ajouter').hidden = true;
    const moi = arC.filter(c => c.cote !== 'eux');
    $('#sv-moi').replaceChildren(...moi.map(c => carte(c, { archive: true })));
    if (!moi.length) $('#sv-moi').replaceChildren(vide('Aucune consigne archivée.'));
    $('#sv-projets').replaceChildren(...arP.map(p => projet(p, { archive: true })));
    if (!arP.length) $('#sv-projets').replaceChildren(el('p', 'sv-vide', 'Aucun projet archivé. « Archiver » sur un projet le range ici pour toute l’équipe, et sa bulle aux Archives du planning.'));
  }

  // --- RANGER, POUR TOUTE L'ÉQUIPE (server/controle.mjs) : archiver, supprimer, remettre — tout de suite à l'écran, en UN appel pour toute la
  // sélection ; selection.js dit le résultat (« Annuler » compris) et demande confirmation avant de supprimer. BAT Studio range aussi la
  // bulle du planning (projets, « À régler ») puis fait battre le pouls : les autres écrans suivent. Une erreur remet ce qui n'est pas fait.
  async function ranger(cles, etat, de){
    for (const cle of cles) masques.set(cle, de);
    peindre();
    try { await api('/api/consignes/vue', { qui: qui(), cles, etat }); }
    catch (e) {
      const faits = new Set(e.faits || []);
      for (const cle of cles) if (!faits.has(cle)) masques.delete(cle);
      peindre(); C.relever({ frais: true }).then(peindre); throw e;
    }
    C.relever({ frais: true }).then(peindre);
  }

  // --- DÉPLACER vers une section du planning (la bulle du projet ; les règles du planning s'appliquent).
  let sections = null, sectionsAt = 0;
  const deplaces = new Map();   // projet → la section où on vient de le mettre (affichée sur sa carte)
  async function lesSections(){
    if (sections && Date.now() - sectionsAt < 60000) return sections;
    const r = await fetch(C.BAT_API + '/api/suivi/sections', { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !Array.isArray(j?.sections)) throw new Error(j?.error || 'Le planning ne répond pas, réessaie.');
    sections = j.sections; sectionsAt = Date.now();
    return sections;
  }
  async function deplacer(p, z){
    try {
      const j = await api(`/api/suivi/${encodeURIComponent(p.projetId)}/section`, { zone: z.id, qui: qui() });
      deplaces.set(p.projetId, z.name);   // dit sur la carte du projet, sans message
      peindre();
    } catch (e) { toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true }); }
  }

  // --- GÉRER D'UN CLIC, SUR LA CARTE (06/12/2026, Charlie : « dans les bulles on doit pouvoir gérer directement la suppression,
  // l'archivage, l'envoi dans Terminé du dossier ») : « Terminé », archiver, supprimer — sans ouvrir de menu.
  // « Terminé » passe la bulle du projet en Terminé dans le planning, comme en la glissant : le planning garde ses règles et
  // fait le reste (reliquat, Mélina et l'auteur prévenus pour le client, historique) ; BAT Studio règle ce qui restait à faire
  // sur ce projet. « Annuler » la ramène d'où elle vient.
  const ID_OK = /^[A-Za-z0-9_-]{1,64}$/;
  const finis = new Set();   // projets qu'on vient de passer en Terminé : montrés terminés tout de suite
  const SANS_TERMINE = new Set(['presse-fini', 'tache', 'devis-refuse', 'devis-valide', 'devis-note', 'bat-demande']);
  const bulleConsigne = c => {
    if (c.sorte === 'info' || SANS_TERMINE.has(c.type)) return '';
    const id = c.carte?.id || c.projetId || '';
    return ID_OK.test(id) ? id : '';
  };
  function rond(icone, label, fn, danger){
    const b = el('button', 'olda-rond' + (danger ? ' olda-rond--danger' : '')); b.type = 'button';
    b.setAttribute('aria-label', label); b.title = label;
    b.innerHTML = `<span class="olda-i olda-i--${icone}" aria-hidden="true"></span>`;
    b.onclick = fn;
    return b;
  }
  // compact (les cartes de gauche) : « Terminé » en icône seule ; archiver, supprimer et remettre restent dans le « ⋯ » : la carte tient sur 3 lignes.
  function gerer(cle, nom, finir, archive, compact = false){
    const g = el('span', 'sv-gerer');
    if (finir) {
      const t = el('button', 'olda-btn olda-btn--texte olda-btn--compact'); t.type = 'button';
      t.innerHTML = '<span class="olda-i olda-i--valider" aria-hidden="true"></span>';
      if (!compact) t.append(' Terminé');
      t.title = `Passer ${nom} en Terminé dans le planning`; t.setAttribute('aria-label', `Terminé : ${nom}`);
      t.onclick = () => { t.disabled = true; finir(); };
      g.append(t);
    }
    if (CLE_OK.test(cle) && !compact) {
      g.append(archive ? rond('retour', `Remettre ${nom}`, () => selDe(cle).remettre([cle]))
        : rond('boite', `Archiver ${nom}`, () => selDe(cle).archiver([cle])));
      g.append(rond('supprimer', `Supprimer ${nom}`, () => selDe(cle).supprimer([cle]), true));
    }
    return g;
  }
  async function terminer(id, nom, { c, p, li }){
    const montrer = () => {
      if (c) { partis.add(c.id); li?.classList.add('sv-part'); setTimeout(peindre, 250); }
      if (p) { finis.add(p.projetId); peindre(); }
    };
    const defaire = () => { if (c) partis.delete(c.id); if (p) finis.delete(p.projetId); peindre(); };
    montrer();
    try {
      const j = await api(`/api/suivi/${encodeURIComponent(id)}/section`, { zone: 'termine', qui: qui() });
      if (!j.inchange && j.de && j.de !== 'termine') toast(`${nom} : terminé.`, { action: { label: 'Annuler', onClick: () => revenir(id, j.de, defaire) } });
    } catch (e) {
      defaire();
      toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true });
    }
    C.relever().then(peindre);
  }
  async function revenir(id, zone, defaire){
    defaire();
    try { await api(`/api/suivi/${encodeURIComponent(id)}/section`, { zone, qui: qui() }); }
    catch (e) { toast(e.message || 'Réseau indisponible, réessaie.', { erreur: true }); }
    C.relever().then(peindre);
  }

  // --- LE MENU ET LA SÉLECTION : le standard commun (selection.js) — clic droit, ⌘/Maj + clic, la case ronde,
  // Archiver / Supprimer (avec confirmation) pour un élément ou toute la sélection. Ici, les actions propres seulement.
  function actionsDe(cle){
    const x = registre.get(cle); if (!x) return [];
    if (x.b) return [{ label: 'Voir le planning', fn: () => ouvrirLien(PLANNING) },
      { label: 'Copier le nom du client', fn: async () => { try { await copier(x.b.client); } catch (e) { toast(e.message, { erreur: true }); } } }];
    if (x.c) {
      const c = x.c;
      const copier1 = { label: 'Copier le message', fn: async () => { try { await copier([c.phrase, c.detail].filter(Boolean).join('\n')); } catch (e) { toast(e.message, { erreur: true }); } } };
      if (x.archive) return [copier1];
      const rep = x.attente ? [] : reponses(c).map(a => ({ label: a.label, fn: () => repondre(c, a, x.li) }));
      return [...rep, ...(rep.length ? ['-'] : []), copier1];
    }
    const p = x.p;
    const nom = [p.client, p.projet].filter(Boolean).join(' · ');
    const copierNom = { label: 'Copier le nom du client', fn: async () => { try { await copier(p.client || nom); } catch (e) { toast(e.message, { erreur: true }); } } };
    const planning = { label: 'Voir le planning', fn: () => ouvrirLien(PLANNING) };
    const bat = /^devis-/.test(p.projetId) ? [] : [{ label: 'Ouvrir le BAT', fn: () => ouvrirBat(`/?projet=${encodeURIComponent(p.projetId)}`) }];
    const dep = { label: 'Déplacer vers…', sous: async () => (await lesSections()).map(z => ({ label: z.name, fn: () => deplacer(p, z) })) };
    return [dep, planning, ...bat, copierNom];
  }
  const nomDe = cle => {
    const x = registre.get(cle);
    if (x?.c) return x.c.client || aFaire(x.c) || x.c.phrase;
    if (x?.p) return [x.p.client || 'Client', x.p.projet].filter(Boolean).join(' · ');
    if (x?.b) return [x.b.client || 'Client', x.b.projet].filter(Boolean).join(' · ');
    return '';
  };
  // Ce que c'est, pour le menu et la confirmation : des consignes, des dossiers (À régler), ou les deux.
  const motMoi = ids => ids.every(c => c.startsWith('b:')) ? { un: 'dossier', plusieurs: 'dossiers' }
    : ids.every(c => c.startsWith('c:')) ? { un: 'consigne', plusieurs: 'consignes', feminin: true } : { un: 'élément', plusieurs: 'éléments' };
  // Ce que la suppression entraîne, dit dans la confirmation.
  const definitif = ids => {
    const n = ids.length, bulles = ids.filter(c => !c.startsWith('c:')).length;
    const tous = n > 1 ? 'Ils disparaissent' : 'Il disparaît';
    return bulles ? `${tous} pour toute l’équipe, et ${bulles > 1 ? 'leurs bulles sont supprimées' : 'sa bulle est supprimée'} du Planning.`
      : `${tous} des Notifications de toute l’équipe.`;
  };
  const gestion = mot => ({
    items: '[data-cle]', id: n => n.dataset.cle, nom: nomDe, mot,
    actions: ids => (ids.length === 1 ? actionsDe(ids[0]) : []),
    archive: () => mode === 'archives',
    archiver: ids => ranger(ids, 'archive', 'vue'),
    desarchiver: ids => ranger(ids, '', 'archives'),
    remettre: 'Remettre',
    supprimer: ids => ranger(ids, 'supprime', mode === 'archives' ? 'archives' : 'vue'),
    definitif,
  });
  const S = window.oldaSelection;
  const selMoi = S.liste($('#sv-moi'), gestion(motMoi));
  const selProjets = S.liste($('#sv-projets'), gestion({ un: 'projet', plusieurs: 'projets' }));
  const selDe = cle => (cle.startsWith('p:') ? selProjets : selMoi);
  const menuOuvert = () => S.ouvert();
  // Un menu ouvert ne disparaît pas sous la souris : on redessine à sa fermeture.
  let repeindre = false;
  addEventListener('olda:menu-ferme', () => { if (repeindre) { repeindre = false; peindre(); } });

  // À faire | Archives

  $('#sv-ajouter').onclick = async () => {
    // Julien : la réimpression se demande sur la bulle du planning (les logos déjà produits y sont).
    if (qui() === 'julien') { ouvrirLien(PLANNING); toast('Ouvre la bulle du client, puis « Réimprimer » : je préviens Charlie.'); return; }
    // Le client se cherche parmi les bulles du planning et les derniers BAT : on les relève avant d'ouvrir (sans rien bloquer si BAT Studio ne répond pas).
    const lire = chemin => fetch(C.BAT_API + chemin, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    const [cartes, index] = await Promise.all([lire('/api/planning/cartes'), lire('/api/data/projects-index.json')]);
    const planning = (Array.isArray(cartes?.cartes) ? cartes.cartes : []).filter(c => c?.id && c.client);
    const recents = [...new Set((Array.isArray(index) ? index : []).filter(x => x?.client).sort((x, y) => String(y.updatedAt || '').localeCompare(String(x.updatedAt || ''))).map(x => x.client))].slice(0, 40);
    await window.oldaDemandeBat.ouvrir({ chercher: produitDe, envoyer: envoyerDemandeBat, planning, recents });
  };

  // LA DEMANDE DE BAT (06/12/2026, demande-bat.js) : la vraie référence (TopTex, via BAT Studio) et ses coloris ; à l'envoi,
  // 1) la bulle du planning : celle du client si elle existe déjà (même nom), sinon une bulle « BAT en cours » neuve ;
  // 2) les logos importés dans le dossier du client (Dropbox, -01_ORIGINAUX_CLIENT) ;
  // 3) la demande rangée (data/demandes/<projet>.json) : BAT Studio s'en sert pour ouvrir le BAT PRÉREMPLI (produits, couleurs, faces) ;
  // 4) la notification à Charlie, dont le bouton ouvre ce BAT.
  const produitDe = ref => api('/api/toptex/product', { ref });
  const sans = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const OPP_LIBRE = /^[\w-]{1,64}$/;
  async function envoyerDemandeBat(v){
    const b = v.bulle;
    const estBat = b && /^bat-[\w-]{1,60}$/.test(b.id) && !/^bat-(shop|mix|cotes|plq)-|-test$|-r\d+$/.test(b.id);
    const estOpp = b && !estBat && OPP_LIBRE.test(b.id) && !/^(bat|plq)-/.test(b.id) && b.zone === 'opportunite';
    const pid = estBat ? b.id.slice(4) : ([sans(v.client), sans(v.projet)].filter(Boolean).join('-')).slice(0, 51).replace(/-+$/, '') || 'demande';
    const bulleId = 'bat-' + pid, dossierId = estOpp ? b.id : bulleId;
    if (!estBat && !estOpp) await api('/api/planning', { id: bulleId, zone: 'opportunite', client: v.client, projet: v.projet, siAbsente: true });
    const articles = [];
    for (const a of v.articles) {
      const emplacements = [];
      for (const e of a.emplacements) {
        let logo = '', chemin = '';
        if (e.fichier) {
          logo = `${a.ref} ${e.nom} - ${e.fichier.name}`;
          const q = new URLSearchParams({ client: v.client, projet: v.projet, nom: logo });
          const r = await fetch(`${C.BAT_API}/api/opportunites/${encodeURIComponent(dossierId)}/fichier?${q}`, { method: 'PUT', headers: { 'Content-Type': e.fichier.type || 'application/octet-stream' }, body: e.fichier }).catch(() => null);
          const j = r ? await r.json().catch(() => ({})) : {};
          if (!r?.ok) throw new Error(`Le logo « ${e.fichier.name} » n’est pas parti${r ? ' : ' + (j.error || 'refusé') : ' : réseau indisponible'}. Réessaie.`);
          chemin = typeof j.chemin === 'string' ? j.chemin : '';   // où Dropbox l'a rangé (BAT Studio le pose sur sa face)
        }
        emplacements.push({ nom: e.nom, logo, chemin, note: e.note });
      }
      articles.push({ ref: a.ref, produit: a.produit, couleur: a.couleur, ...(a.horsApi ? { horsApi: true } : {}), emplacements });
    }
    // Une demande de plus sur le même BAT s'ajoute à celle qui n'a pas encore été ouverte.
    const chemin = `${C.BAT_API}/api/data/demandes/${encodeURIComponent(pid)}.json`;
    const avant = await fetch(chemin, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    const reprise = avant && !avant.traitee ? avant.articles || [] : [];
    const dem = { pid, opp: estOpp ? b.id : (avant?.opp || ''), client: v.client, projet: v.projet, de: qui(), at: new Date().toISOString(), articles: [...reprise, ...articles], traitee: false };
    const rd = await fetch(chemin, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dem) }).catch(() => null);
    if (!rd?.ok) throw new Error('La demande n’a pas pu être rangée. Réessaie.');
    await api('/api/notifs', { type: 'bat-demande', de: qui(), client: v.client, projet: v.projet, projetId: pid, titre: `${v.client} : BAT demandé`, texte: v.texte, lien: `/?demande=${encodeURIComponent(pid)}` });
    C.relever().then(peindre);
  }

  async function demarrer(){
    if (!qui()) {
      const v = await window.oldaMessages.choisir({ titre: 'Qui est au poste ?', texte: 'Je te montre ce que tu as à faire.', choix: Object.entries(C.NOMS).map(([valeur, label]) => ({ label, valeur })) });
      if (!v) return;
      try { localStorage.setItem('olda_poste', v); } catch (_) {}
    }
    await C.relever(); peindre();
  }
  // Relevé identique au précédent : on ne redessine pas (un bouton qu'on clique reste le même).
  let dernier = '';
  window.addEventListener('olda:consignes', (e) => {
    const s = JSON.stringify(e.detail);
    if (s !== dernier) { dernier = s; peindre(); }
  });
  // Le planning change son tri ou sa recherche (le Dashboard l'écrit) : la page se range pareil, tout de suite.
  addEventListener('storage', e => { if (e.key === TRI) peindre(); });
  setInterval(() => { if (!menuOuvert()) peindre(); }, 60000);   // « il y a 12 min » avance
  if (window.oldaMessages) demarrer(); else addEventListener('load', demarrer);
})();
