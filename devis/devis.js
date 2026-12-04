// DEVIS RAPIDE (03/12/2026) — l'écran de la tablette du comptoir.
//
// Toujours branché à BAT Studio : les tarifs (settings.json), le catalogue des vêtements
// (catalogue.json) et le prix d'achat TopTex (/api/stock/prix) viennent de son API, par le
// relais /olda-bat/ du Dashboard (même adresse que la page : le cookie Cloudflare Access suit).
// Le calcul est celui du BAT (moteur.js) : le prix dit au comptoir est celui du BAT.
//
// Trois gestes : choisir le vêtement (gauche), toucher l'endroit du logo (centre), régler la
// quantité (droite). Le prix, lui, est toujours là, en bas à droite.
// Un client en demande souvent plusieurs : chaque référence (vêtement, couleur, emplacements, quantité)
// a sa pastille au-dessus du vêtement, avec son total ; le logo, le délai et le geste valent pour tout le devis.

import {
  ZONES, ETATS, DELAIS, calculer, echelle, euros, texteEbp, lireTarifs, lireTgca, prixZone, refKey,
  reventeTextile, demandeTopTex, horsGrille,
} from './moteur.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const API = location.origin + '/olda-bat';
const ECHELLE = [1, 2, 5, 10, 20, 30, 50];

// ------------------------------------------------------------------ l'état
const E = {
  produits: [], T: lireTarifs(), tgca: 4,
  connecte: null, misAJour: 0,          // null = pas encore su ; true = à jour ; false = hors ligne (derniers tarifs)
  rayon: 'HOMME', vue: 'front',
  lignes: [], active: 0,                // les références du devis ; `active` = celle qu'on règle
  olda: false, etat: 'ready', nbLogos: 1, delai: 'std', geste: 0,
  faits: new Set(), copie: null,        // les étapes 5 et 6 faites (pour tout le devis) ; ce qui a été copié pour EBP
};
const ARRIERE = () => ({ vue: 'front', active: 0, olda: false, etat: 'ready', nbLogos: 1, delai: 'std', geste: 0, faits: new Set(), copie: null });
const MAX_LIGNES = 12;
let numLigne = 0;
// Une référence neuve : aucun emplacement d'avance (c'est l'étape 2), ses étapes 1 à 4 restent à faire.
const nouvelleLigne = (o = {}) => ({ id: 'r' + (++numLigne), pid: null, couleur: null, zones: new Set(), n: 1, faits: new Set(), ...o });
const L = () => E.lignes[E.active];

const RAYONS = [['HOMME', 'Homme'], ['FEMME', 'Femme'], ['ENFANT', 'Enfant'], ['BEBE', 'Bébé']];
const rayonDe = (p) => (['HOMME', 'FEMME', 'ENFANT', 'BEBE'].includes(p.category) ? p.category : 'AUTRE');
const TYPES = ['T-shirt', 'Sweat', 'Débardeur'];
const PLURIEL = { 'T-shirt': 'T-shirts', Sweat: 'Sweats', 'Débardeur': 'Débardeurs', Pochette: 'Pochettes', 'Tote bag': 'Totes' };

const produitDe = (l) => E.produits.find((p) => p.id === l?.pid) || null;
const produit = () => produitDe(L());
const forme = (p) => (p?.sleeveType === 'long' ? 'sweat' : p?.sleeveType === 'sleeveless' ? 'debardeur' : 'tee');
const couleurDe = (l) => { const p = produitDe(l); return p?.colors?.find((c) => c.slug === l.couleur) || p?.colors?.[0] || null; };
const couleur = () => couleurDe(L());
// Les logos posés dans tout le devis : la préparation se compte une fois par logo différent, au plus un par emplacement.
const posees = () => E.lignes.reduce((s, l) => s + (produitDe(l) ? l.zones.size : 0), 0);
const borneLogos = () => { E.nbLogos = Math.max(1, Math.min(E.nbLogos, posees())); };

// ------------------------------------------------------------------ l'API
async function lire(chemin) {
  const r = await fetch(API + chemin, { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { statut: r.status });
  return r.json();
}
const CLE_DONNEES = 'olda-devis-donnees-v1';
function alleger(c) {
  return (c?.products || []).filter((p) => p && p.id).map((p) => ({
    id: p.id, refSupplier: p.refSupplier || '', refInternal: p.refInternal || '', name: p.name || '', designation: p.designation || '',
    category: p.category || '', type: p.type || '', sleeveType: p.sleeveType || '',
    colors: (p.colors || []).map((k) => ({ slug: k.slug, label: k.label || k.slug, hex: k.hex || '', vignette: k.views?.front?.thumb || k.views?.front?.medium || '' })),
  }));
}
function appliquer({ produits, tarifs, rentabilite }) {
  if (produits) E.produits = produits;
  E.T = lireTarifs(tarifs);
  E.tgca = lireTgca(rentabilite);
}
function lireCache() {
  try { return JSON.parse(localStorage.getItem(CLE_DONNEES) || 'null'); } catch { return null; }
}
function ecrireCache(o) {
  try { localStorage.setItem(CLE_DONNEES, JSON.stringify({ ...o, ts: Date.now() })); } catch { /* plein ou refusé : tant pis */ }
}
// Le catalogue et les tarifs : le cache d'abord (l'écran s'ouvre tout de suite), puis l'API.
async function charger({ catalogue = true } = {}) {
  const cache = lireCache();
  try {
    const [c, s] = await Promise.all([
      catalogue ? lire('/api/data/catalogue.json') : null,
      lire('/api/data/settings.json').catch((e) => { if (e.statut === 404) return {}; throw e; }),
    ]);
    const produits = c ? alleger(c) : E.produits;
    appliquer({ produits, tarifs: s?.tarifs, rentabilite: s?.rentabilite });
    ecrireCache({ produits, tarifs: s?.tarifs, rentabilite: s?.rentabilite });
    E.connecte = true; E.misAJour = Date.now();
  } catch (e) {
    if (e.statut === 401 || e.statut === 403 || (e.statut === 404 && !cache?.produits?.length && !E.produits.length)) throw e;
    // Hors ligne (ou l'API ne répond pas) : les derniers tarifs vus, dits comme tels.
    if (!E.produits.length && cache?.produits?.length) appliquer(cache);
    if (!E.produits.length) throw e;
    E.connecte = false;
  }
}

// TopTex : l'achat et le poids d'une référence qui n'a pas de revente en grille. Trois à la fois,
// celle du vêtement choisi d'abord ; gardés 12 h sur la tablette pour que le prix soit là tout de suite.
const TT = new Map();
const CLE_TT = 'olda-devis-toptex-v1';
function lireTT() {
  try {
    for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(CLE_TT) || '{}'))) {
      if (Date.now() - v.ts < 12 * 3600e3 && v.prix > 0) TT.set(k, { prix: v.prix, poids: v.poids ?? null, etat: 'ok', ts: v.ts });
    }
  } catch { /* cache illisible : on redemande */ }
}
function ecrireTT() {
  try { localStorage.setItem(CLE_TT, JSON.stringify(Object.fromEntries([...TT].filter(([, v]) => v.etat === 'ok')))); } catch { /* idem */ }
}
const ttDe = (ref) => TT.get(refKey(ref)) || null;
const fileTT = [];
let enVol = 0;
function demanderTT(ref, { devant = false } = {}) {
  const k = refKey(ref);
  if (!k || TT.has(k) || !demandeTopTex(ref, E.T)) return;
  const cle = String(ref).trim().toUpperCase();
  const x = { prix: null, poids: null, etat: 'attente', ts: 0 };
  TT.set(k, x);
  if (!/^[A-Z0-9._-]{2,30}$/.test(cle)) { x.etat = 'absent'; return; }
  const tache = () => {
    enVol++;
    lire(`/api/stock/prix?ref=${encodeURIComponent(cle)}&poids=1`)
      .then((j) => { x.prix = +j?.prix > 0 ? +j.prix : null; x.poids = +j?.poids > 0 ? +j.poids : null; x.etat = x.prix ? 'ok' : 'absent'; x.ts = Date.now(); })
      .catch(() => { x.etat = 'absent'; })
      .finally(() => { enVol--; ecrireTT(); suivant(); planifier({ liste: true }); });
  };
  if (devant) fileTT.unshift(tache); else fileTT.push(tache);
  suivant();
}
function suivant() { while (enVol < 3 && fileTT.length) fileTT.shift()(); }
function precharger() {
  const p = produit();
  if (p) demanderTT(p.refSupplier, { devant: true });
  for (const x of E.produits) if (!horsGrille(x)) demanderTT(x.refSupplier);
}

// ------------------------------------------------------------------ les étapes
// Sept étapes numérotées, dans l'ordre de l'écran : un débutant suit les numéros, sans rien oublier.
// 1 à 4 se font pour chaque référence ; 5 et 6 pour tout le devis ; 7, c'est copier.
// Une étape est faite quand on l'a touchée (même pour garder le choix proposé) ; une pastille faite passe au vert.
// Sans aucun logo posé (vêtement vierge, choisi à l'étape 2), l'étape 6 n'a rien à demander : elle est faite.
const ETAPES = {
  1: 'Choisissez le vêtement à gauche (« + » pour en mettre plusieurs).',
  2: 'Touchez l’endroit du logo sur le vêtement (encore une fois pour l’enlever).',
  3: 'Choisissez la couleur, sous le vêtement.',
  4: 'Indiquez la quantité, à droite.',
  5: 'Choisissez le délai.',
  6: 'Logo : du client ou OLDA, puis son état.',
  7: 'Tout est prêt : copiez pour EBP (ou « + » pour un autre vêtement).',
};
const texteEtape = (n) => (n === 1 && enTiroir.matches ? 'Choisissez le vêtement : touchez la référence en haut.' : ETAPES[n]);
const etapeFaite = (n, l = L()) => (n <= 4 ? l.faits.has(n) : n === 6 ? E.faits.has(6) || (posees() === 0 && E.lignes.every((x) => x.faits.has(2))) : n === 7 ? E.copie === JSON.stringify(contenu()) : E.faits.has(n));
// La prochaine étape : d'abord la référence qu'on règle, puis les autres, puis le devis. null = tout est fait et copié.
function etapeCourante() {
  for (const n of [1, 2, 3, 4]) if (!etapeFaite(n)) return { n, ligne: null };
  const i = E.lignes.findIndex((l) => [1, 2, 3, 4].some((n) => !etapeFaite(n, l)));
  if (i >= 0) return { n: [1, 2, 3, 4].find((n) => !etapeFaite(n, E.lignes[i])), ligne: i };
  for (const n of [5, 6, 7]) if (!etapeFaite(n)) return { n, ligne: null };
  return null;
}
function dessinerEtapes() {
  const c = etapeCourante();
  for (const b of document.querySelectorAll('.dq-num[data-etape]')) {
    const n = +b.dataset.etape, fait = etapeFaite(n);
    b.textContent = fait ? '✓' : n;
    b.classList.toggle('est-fait', fait);
    b.classList.toggle('est-courant', !fait && c?.n === n && c.ligne == null);
  }
  const g = $('#dq-guide');
  if (!c) { g.innerHTML = '<i class="dq-num est-fait">✓</i><span>Copié. Collez dans EBP, puis « Nouveau » pour le client suivant.</span>'; return; }
  const ref = c.ligne != null ? `Référence ${c.ligne + 1} · ` : '';
  g.innerHTML = `<i class="dq-num est-courant">${c.n}</i><span><b>${ref}Étape ${c.n} sur 7.</b> ${esc(texteEtape(c.n))}</span>`;
}

// ------------------------------------------------------------------ le calcul
const entree = () => ({
  lignes: E.lignes.map((l) => {
    const p = produitDe(l);
    return { id: l.id, produit: p, couleur: couleurDe(l)?.label || '', n: l.n, zones: [...l.zones], tt: ttDe(p?.refSupplier) };
  }),
  olda: E.olda, nbLogos: E.nbLogos, etat: E.etat, delai: E.delai, geste: E.geste, tarifs: E.T, tgca: E.tgca,
});
let R = null;

// ------------------------------------------------------------------ le dessin des vêtements
// Un dessin à plat (400 × 440), la couleur du coloris en remplissage. Les emplacements sont en
// unités du dessin : [x, y] un point (petit logo), [x, y, largeur, hauteur] une zone (grand logo).
const COL_AVANT = 'Q236 70 200 70 Q164 70 138 34';
const COL_DOS = 'Q236 46 200 46 Q164 46 138 34';
const FORMES = {
  tee: {
    corps: (dos) => `M138 34 L96 48 L22 92 L58 160 L98 138 L98 404 Q98 410 104 410 L296 410 Q302 410 302 404 L302 138 L342 160 L378 92 L304 48 L262 34 ${dos ? COL_DOS : COL_AVANT} Z`,
    col: (dos) => (dos ? 'M147 38 Q170 54 200 54 Q230 54 253 38' : 'M147 38 Q170 62 200 62 Q230 62 253 38'),
    plis: ['M30 106 L64 152', 'M370 106 L336 152', 'M98 392 L302 392'],
    zones: {
      front: { coeur: [256, 130], anticoeur: [144, 130], mancheG: [346, 108], mancheD: [54, 108], grandAvant: [126, 108, 148, 152] },
      back: { nuque: [200, 84], grandDos: [122, 128, 156, 164] },
    },
  },
  sweat: {
    corps: (dos) => `M138 34 L100 46 L50 80 L12 316 L66 326 L98 170 L98 398 Q98 404 104 404 L296 404 Q302 404 302 398 L302 170 L334 326 L388 316 L350 80 L300 46 L262 34 ${dos ? COL_DOS : COL_AVANT} Z`,
    col: (dos) => (dos ? 'M147 38 Q170 54 200 54 Q230 54 253 38' : 'M147 38 Q170 62 200 62 Q230 62 253 38'),
    plis: ['M20 288 L72 298', 'M380 288 L328 298', 'M98 374 L302 374'],
    zones: {
      front: { coeur: [256, 130], anticoeur: [144, 130], mancheG: [352, 190], mancheD: [48, 190], grandAvant: [126, 108, 148, 152] },
      back: { nuque: [200, 84], grandDos: [122, 128, 156, 164] },
    },
  },
  debardeur: {
    corps: (dos) => `M148 30 L126 30 Q122 96 98 128 L98 404 Q98 410 104 410 L296 410 Q302 410 302 404 L302 128 Q278 96 274 30 L252 30 ${dos ? 'Q236 62 200 62 Q164 62 148 30' : 'Q236 90 200 90 Q164 90 148 30'} Z`,
    col: () => '',
    plis: ['M98 392 L302 392'],
    zones: {
      front: { coeur: [252, 150], anticoeur: [148, 150], grandAvant: [126, 122, 148, 150] },
      back: { nuque: [200, 100], grandDos: [122, 140, 156, 150] },
    },
  },
};
// Les silhouettes de la liste (sans photo, ou photo qui ne charge pas).
const SILHOUETTES = {
  tee: '<path d="M8 3 L3 6 L5 10 L7 9 V21 H17 V9 L19 10 L21 6 L16 3 Q14 6 12 6 Q10 6 8 3Z"/>',
  sweat: '<path d="M8 3 L4 5 L2 18 L5 19 L7 10 V21 H17 V10 L19 19 L22 18 L20 5 L16 3 Q14 6 12 6 Q10 6 8 3Z"/>',
  debardeur: '<path d="M9 3 Q9 7 7 9 V21 H17 V9 Q15 7 15 3 Q14 6 12 6 Q10 6 9 3Z"/>',
};
const silhouette = (f) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SILHOUETTES[f] || SILHOUETTES.tee}</svg>`;

const sombre = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return false; const n = parseInt(m[1], 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 90; };

function dessinerScene() {
  const p = produit();
  const hote = $('#dq-scene');
  if (!p) { hote.innerHTML = ''; return; }
  const f = FORMES[forme(p)];
  const dos = E.vue === 'back';
  const zones = f.zones[E.vue] || {};
  const c = couleur();
  const hex = c?.hex || '#d6dde3';
  const trait = sombre(hex) ? 'rgba(255,255,255,.28)' : 'rgba(32,41,48,.22)';
  hote.classList.toggle('dq-scene--sombre', sombre(hex));
  const boutons = Object.entries(zones).sort(([, a], [, b]) => b.length - a.length).map(([id, g]) => {
    const grand = g.length === 4;
    const pos = grand ? `left:${(g[0] / 4).toFixed(2)}%;top:${(g[1] / 4.4).toFixed(2)}%;width:${(g[2] / 4).toFixed(2)}%;height:${(g[3] / 4.4).toFixed(2)}%` : `left:${(g[0] / 4).toFixed(2)}%;top:${(g[1] / 4.4).toFixed(2)}%`;
    // Sur le vêtement, une manche se dit « Manche » (même prix des deux côtés) ; son étiquette passe au-dessus.
    const manche = ZONES[id].face === 'sideLeft' || ZONES[id].face === 'sideRight';
    return `<button type="button" class="dq-zone ${grand ? 'dq-zone--grand' : 'dq-zone--point'}${manche || id === 'nuque' ? ' dq-zone--haut' : ''}" data-zone="${id}" aria-pressed="false" style="${pos}" aria-label="${esc(ZONES[id].nom)}"><span class="olda-i olda-i--plus" aria-hidden="true"></span><span class="dq-zone__nom">${esc(manche ? 'Manche' : ZONES[id].nom)}<b data-prix></b></span></button>`;
  }).join('');
  hote.innerHTML = `
    <svg class="dq-vet" viewBox="0 0 400 440" role="img" aria-label="${esc(p.type || 'Vêtement')} vu ${dos ? 'de dos' : 'de face'}">
      <path class="dq-tissu" d="${f.corps(dos)}" fill="${esc(hex)}"/>
      <path d="${f.corps(dos)}" fill="url(#dq-ombre)"/>
      <path class="dq-trait" d="${f.corps(dos)}" style="stroke:${trait}"/>
      ${f.col(dos) ? `<path class="dq-pli" d="${f.col(dos)}" style="stroke:${trait}"/>` : ''}
      ${f.plis.map((d) => `<path class="dq-pli" d="${d}" style="stroke:${trait}"/>`).join('')}
      <defs><linearGradient id="dq-ombre" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>
    </svg>${boutons}`;
  majZones();
}
// L'état et le prix de chaque emplacement : sans refaire le dessin.
function majZones() {
  const p = produit();
  for (const b of document.querySelectorAll('.dq-zone')) {
    const id = b.dataset.zone;
    const on = L().zones.has(id);
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('.olda-i').className = 'olda-i ' + (on ? 'olda-i--valider' : 'olda-i--plus');
    const prix = p ? prixZone(id, p, E.T, E.olda) : null;
    const el = b.querySelector('[data-prix]');
    el.textContent = prix == null ? 'devis' : euros(prix);
    b.classList.toggle('dq-zone--efface', !on && (id === 'coeur' || id === 'anticoeur') && L().zones.has('grandAvant'));
  }
}

function dessinerCouleurs() {
  const p = produit();
  const hote = $('#dq-couleurs');
  const cs = p?.colors || [];
  if (!cs.length) { hote.innerHTML = ''; return; }
  const c = couleur();
  // Le nom de la couleur choisie est écrit sur la pastille de la référence, au-dessus du vêtement.
  hote.innerHTML = `<div class="dq-couleurs__rang" role="group" aria-label="Couleur">${cs.map((k) => `<button type="button" class="dq-pastille" data-couleur="${esc(k.slug)}" style="--c:${esc(k.hex || '#d6dde3')}" aria-pressed="${k.slug === c?.slug}" aria-label="${esc(k.label)}" title="${esc(k.label)}"></button>`).join('')}</div>`;
  const rang = hote.querySelector('.dq-couleurs__rang'), on = rang.querySelector('[aria-pressed="true"]');
  if (on) rang.scrollLeft += on.getBoundingClientRect().left - rang.getBoundingClientRect().left - (rang.clientWidth - on.offsetWidth) / 2;
}

// ------------------------------------------------------------------ la liste des vêtements
const vignetteUrl = (rel) => (rel ? `${API}/catalogue/${rel.split('/').map(encodeURIComponent).join('/')}` : '');
function notePrix(p) {
  if (horsGrille(p)) return 'sur devis';
  const v = reventeTextile(p.refSupplier, E.T, ttDe(p.refSupplier), E.tgca);
  if (v.prix != null) return `textile ${euros(v.prix)}`;
  return ttDe(p.refSupplier)?.etat === 'attente' || demandeTopTex(p.refSupplier, E.T) && !ttDe(p.refSupplier) ? 'textile …' : 'à renseigner';
}
function dessinerRayons() {
  const comptes = {};
  for (const p of E.produits) if (!horsGrille(p)) comptes[rayonDe(p)] = (comptes[rayonDe(p)] || 0) + 1;
  if (!comptes[E.rayon]) E.rayon = RAYONS.find(([k]) => comptes[k])?.[0] || 'HOMME';
  $('#dq-rayons').innerHTML = RAYONS.filter(([k]) => comptes[k]).map(([k, l]) => `<button type="button" role="tab" data-rayon="${k}" aria-selected="${k === E.rayon}">${l}</button>`).join('');
}
function dessinerListe() {
  dessinerRayons();
  const liste = E.produits.filter((p) => rayonDe(p) === E.rayon && !horsGrille(p));
  const n = E.produits.filter((p) => !horsGrille(p)).length;
  $('#dq-note-liste').textContent = `${n} modèle${n > 1 ? 's' : ''}`;
  const types = [...new Set(liste.map((p) => p.type || 'Autre'))].sort((a, b) => (TYPES.indexOf(a) + 1 || 99) - (TYPES.indexOf(b) + 1 || 99) || a.localeCompare(b, 'fr'));
  $('#dq-liste').innerHTML = types.map((t) => `<div class="olda-nav__groupe">${esc(PLURIEL[t] || t)}</div>` + liste.filter((p) => (p.type || 'Autre') === t).map((p) => {
    const img = vignetteUrl(p.colors?.[0]?.vignette);
    const ref = p.refSupplier || p.name || 'Modèle';
    // Toucher la carte : ce vêtement pour la référence qu'on règle. « + » : un vêtement DE PLUS dans le devis.
    return `<div class="dq-el" data-el="${esc(p.id)}"><button type="button" class="olda-element" data-pid="${esc(p.id)}" aria-current="${p.id === L()?.pid}">
      <span class="olda-element__vignette">${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">` : silhouette(forme(p))}</span>
      <span class="olda-element__texte"><span class="olda-element__titre">${p.refInternal ? `<span class="olda-element__num">${esc(p.refInternal)}</span>` : ''}<span>${esc(ref)}</span></span>
      <span class="olda-element__note" data-note>${esc(notePrix(p))}</span></span></button>
      <button type="button" class="dq-el__plus" data-ajout="${esc(p.id)}" aria-label="Ajouter ${esc(ref)} au devis" title="Ajouter au devis (une référence de plus)"><span class="olda-i olda-i--plus" aria-hidden="true"></span><i class="dq-el__nb" hidden></i></button></div>`;
  }).join('')).join('') + '<p class="dq-hors">Pochettes, totes, casquettes et broderie : sur devis, avec l’atelier.</p>';
}
// Combien de références du devis portent chaque vêtement : un chiffre sur son « + ».
function majComptesListe() {
  const c = {};
  for (const l of E.lignes) if (l.pid) c[l.pid] = (c[l.pid] || 0) + 1;
  for (const el of document.querySelectorAll('#dq-liste [data-el]')) {
    const nb = el.querySelector('.dq-el__nb'), k = c[el.dataset.el] || 0;
    nb.hidden = !k; nb.textContent = k;
    el.classList.toggle('est-au-devis', !!k);
  }
}
function majNotesListe() {
  for (const b of document.querySelectorAll('#dq-liste [data-pid]')) {
    const p = E.produits.find((x) => x.id === b.dataset.pid);
    const n = b.querySelector('[data-note]');
    if (p && n) n.textContent = notePrix(p);
  }
}
// Une photo qui ne charge pas : la silhouette, pas une image cassée.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.closest('.olda-element__vignette')) return;
  const p = E.produits.find((x) => x.id === img.closest('[data-pid]')?.dataset.pid);
  img.closest('.olda-element__vignette').innerHTML = silhouette(forme(p));
}, true);

// ------------------------------------------------------------------ la commande (colonne de droite)
function dessinerDelais() {
  $('#dq-delais').innerHTML = Object.entries(DELAIS(E.T)).map(([k, [nom, aide]]) => `<button type="button" role="radio" data-d="${k}" aria-checked="${E.delai === k}">${nom}<small>${esc(aide)}</small></button>`).join('');
}
function dessinerEtats() {
  const hote = $('#dq-etats');
  for (const b of $('#dq-origine').children) b.setAttribute('aria-checked', String((b.dataset.olda === '1') === E.olda));
  if (E.olda) { hote.innerHTML = '<p class="dq-note">Logo de la collection OLDA : rien à préparer.</p>'; return; }
  const nb = posees();
  if (!nb) { hote.innerHTML = '<p class="dq-note">Touchez un emplacement sur le vêtement pour poser un logo.</p>'; return; }
  const t = E.T;
  const prix = { existing: t.existing, ready: t.ready, simple: t.simple, complex: null };
  hote.innerHTML = Object.entries(ETATS).map(([k, nom]) => `<button type="button" class="dq-etat" role="radio" data-etat="${k}" aria-checked="${E.etat === k}"><b>${nom}</b><span>${prix[k] == null ? 'sur devis' : euros(prix[k])}</span></button>`).join('')
    + (nb > 1 ? `<div class="dq-multi"><span>Logos différents</span><div class="dq-pas"><button type="button" class="dq-pas__btn" data-logos="-1" aria-label="Un logo de moins"${E.nbLogos <= 1 ? ' disabled' : ''}>−</button><output aria-live="polite">${E.nbLogos}</output><button type="button" class="dq-pas__btn" data-logos="1" aria-label="Un logo de plus"${E.nbLogos >= nb ? ' disabled' : ''}>+</button></div></div>` : '');
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const nomRef = (l) => { const p = produitDe(l); return p ? p.refSupplier || p.name || 'Modèle' : 'Vêtement'; };
function dessinerPrix() {
  const p = produit();
  R = calculer(entree());
  const plusieurs = E.lignes.length > 1;
  const t = $('#dq-total');
  // Le chiffre
  let montant, lib, sous;
  if (!E.lignes.some(produitDe)) { montant = '—'; lib = 'Total TTC'; sous = 'Choisissez un vêtement'; }
  else if (R.horsGrille) { montant = '—'; lib = 'Sur devis'; sous = 'Un modèle ne se chiffre pas ici'; }
  else {
    montant = (R.provisoire ? '≈ ' : '') + euros(R.total);
    lib = R.provisoire ? 'Sous-total provisoire' : 'Total TTC';
    // Ce qui s'ajoute aux totaux des références (qui sont au-dessus du vêtement) : dit ici, pour que le compte tombe juste.
    const dont = [R.graphisme ? `logo ${euros(R.graphisme)}` : '', R.supplement ? `délai ${euros(R.supplement)}` : ''].filter(Boolean).join(', ');
    sous = (plusieurs ? `${pluriel(E.lignes.length, 'référence')} · ${pluriel(R.pieces, 'pièce')}` : `${pluriel(R.pieces, 'pièce')} · ${euros(Math.round(R.total / Math.max(1, R.pieces) * 100) / 100)} la pièce`)
      + (dont ? ` · dont ${dont}` : '') + (R.geste ? ` · geste − ${euros(R.geste)}` : '');
  }
  // Ce qui mérite d'être dit à la vendeuse : dans la carte du total, à la place du résumé (le pied ne bouge pas).
  let alerte = null;
  if (R.horsGrille) alerte = 'Pochettes, totes, casquettes : sur devis, avec l’atelier.';
  else if (R.graphiques.some((g) => g.etat === 'complex' && g.montant == null)) alerte = 'Logo à créer : la création se chiffre sur devis.';
  else if (R.provisoire && E.lignes.some(produitDe)) alerte = R.enAttente ? 'Prix du textile en cours de vérification…' : 'Une ligne est sur devis : prix provisoire.';
  else if (R.pro) alerte = 'Dès 100 pièces d’une série : devis professionnel.';

  const avant = $('#dq-total-montant').textContent;
  $('#dq-total-montant').textContent = montant;
  $('#dq-total-lib').textContent = lib;
  $('#dq-total-sous').textContent = alerte || sous;
  t.classList.toggle('est-provisoire', !!R.provisoire && !R.horsGrille);
  t.classList.toggle('a-alerte', !!alerte);
  if (avant !== montant && avant !== '—') { t.classList.remove('dq-pop'); void t.offsetWidth; t.classList.add('dq-pop'); }

  // Les notes
  const nz = L().zones.size;
  $('#dq-note-commande').textContent = plusieurs ? `${pluriel(E.lignes.length, 'référence')} · ${pluriel(R.pieces, 'pièce')}`
    : p ? `${p.refSupplier || p.name} · ${pluriel(L().n, 'pièce')}${nz ? ` · ${pluriel(nz, 'logo')}` : ' · sans logo'}` : '';

  // L'échelle des quantités : celle de la référence qu'on règle.
  const art = R.articles[E.active];
  const lignes = p && !art?.horsGrille ? echelle(entree(), ECHELLE, E.active) : [];
  $('#dq-echelle-titre').textContent = plusieurs && art ? `${art.titre} · prix la pièce, selon la quantité` : 'Prix la pièce, selon la quantité';
  $('#dq-echelle').innerHTML = (lignes.length ? lignes : ECHELLE.map((n) => ({ n, piece: null }))).map((l) => `<button type="button" class="dq-palier${l.provisoire ? ' est-provisoire' : ''}" data-n="${l.n}" aria-current="${l.n === L().n}"><span class="dq-palier__n">${l.n}<span class="dq-long"> pièce${l.n > 1 ? 's' : ''}</span><span class="dq-court"> pc${l.n > 1 ? 's' : ''}</span></span><span class="dq-palier__prix">${l.piece == null ? '—' : (l.provisoire ? '<span class="dq-env">≈ </span>' : '') + euros(Math.round(l.piece * 100) / 100)}</span></button>`).join('');

  // Les badges Devant / Dos
  const sur = { front: 0, back: 0 };
  for (const z of L().zones) sur[ZONES[z].face === 'back' ? 'back' : 'front']++;
  for (const b of document.querySelectorAll('[data-vue]')) {
    const i = b.querySelector('.dq-badge');
    const n = sur[b.dataset.vue];
    i.hidden = !n; i.textContent = n;
    b.setAttribute('aria-selected', String(b.dataset.vue === E.vue));
  }
  const exact = document.activeElement?.id === 'dq-qte';
  if (!exact) $('#dq-qte').value = L().n;
  $('[data-qte="-1"]').disabled = L().n <= 1;
  dessinerRefs();
}

// LES RÉFÉRENCES DU DEVIS, au-dessus du vêtement : chacune avec sa quantité et son total. On en touche une
// pour la régler ; « + Référence » (toujours visible, au bout) en ajoute une, copie de celle qu'on règle.
let activeVue = -1;
function dessinerRefs() {
  const hote = $('#dq-refs');
  const plusieurs = E.lignes.length > 1;
  hote.innerHTML = E.lignes.map((l, i) => {
    const a = R?.articles[i], on = i === E.active, c = couleurDe(l), nom = nomRef(l);
    const prix = !a || !produitDe(l) ? '—' : a.unit != null ? euros(a.net) : a.lignes.some((x) => x.note === 'prix TopTex en cours…') ? '…' : 'sur devis';
    const titre = `${nom}${c ? ' ' + c.label : ''} · ${pluriel(l.n, 'pièce')} · ${prix}`;
    return `<div class="dq-ref${on ? ' est-active' : ''}${l.neuf ? ' dq-ref--neuf' : ''}">
      <button type="button" class="dq-ref__btn" role="tab" data-ref="${i}" aria-selected="${on}" aria-label="${esc(titre)}" title="${on ? 'Changer de vêtement' : 'Régler cette référence'}">
        <span class="dq-ref__nom">${on ? '<span class="dq-changer">Changer</span>' : ''}${c ? `<i class="dq-ref__point" style="--c:${esc(c.hex || '#d6dde3')}"></i>` : ''}${esc(nom)}${c ? `<small>${esc(c.label)}</small>` : ''}</span>
        <span class="dq-ref__prix">${l.n} pc${l.n > 1 ? 's' : ''} · <b>${esc(prix)}</b></span>
      </button>${plusieurs ? `<button type="button" class="dq-ref__retirer" data-retirer="${i}" aria-label="Retirer ${esc(nom)}${c ? ' ' + esc(c.label) : ''}" title="Retirer cette référence"><span class="olda-i olda-i--fermer" aria-hidden="true"></span></button>` : ''}
    </div>`;
  }).join('');
  $('#dq-ajouter').disabled = E.lignes.length >= MAX_LIGNES;
  for (const l of E.lignes) delete l.neuf;
  if (activeVue !== E.active) {
    activeVue = E.active;
    const on = hote.querySelector('.est-active');
    if (on) hote.scrollLeft += on.getBoundingClientRect().left - hote.getBoundingClientRect().left - (hote.clientWidth - on.offsetWidth) / 2;
  }
}

function dessinerStatut() {
  const s = $('#dq-statut');
  if (!s) return;
  s.hidden = E.connecte == null;
  s.className = 'olda-pastille dq-statut ' + (E.connecte ? 'olda-pastille--ok' : 'olda-pastille--warn');
  const heure = E.misAJour ? new Date(E.misAJour).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
  s.textContent = E.connecte ? `Tarifs à jour${heure ? ' · ' + heure : ''}` : 'Hors ligne · derniers tarifs';
}

// ------------------------------------------------------------------ le rythme du dessin
let attente = 0, aFaire = {};
function planifier(o = {}) {
  aFaire = { ...aFaire, ...o };
  cancelAnimationFrame(attente);
  attente = requestAnimationFrame(() => {
    if (!E.lignes.length) return;   // pas encore de devis (le catalogue arrive)
    const f = aFaire; aFaire = {};
    if (f.liste) majNotesListe();
    if (f.delais) dessinerDelais();
    if (f.tout) { dessinerListe(); dessinerScene(); dessinerCouleurs(); dessinerDelais(); }
    majZones(); dessinerEtats(); dessinerPrix(); dessinerStatut(); dessinerEtapes(); majComptesListe();
    garder();
  });
}

// La séance tient dans l'onglet : recharger la page ne fait pas perdre le devis.
const CLE_SEANCE = 'olda-devis-seance-v2';
// Ce qui fait le devis (sans les étapes) : sert aussi à savoir si ce qui a été copié est toujours à jour.
const contenu = () => ({
  lignes: E.lignes.map((l) => ({ pid: l.pid, couleur: l.couleur, zones: [...l.zones], n: l.n })),
  olda: E.olda, etat: E.etat, nbLogos: E.nbLogos, delai: E.delai, geste: E.geste,
});
function garder() {
  try {
    const c = contenu();
    c.lignes.forEach((x, i) => { x.faits = [...E.lignes[i].faits]; });
    sessionStorage.setItem(CLE_SEANCE, JSON.stringify({ ...c, active: E.active, vue: E.vue, rayon: E.rayon, faits: [...E.faits], copie: E.copie }));
  } catch { /* ignoré */ }
}
function restaurer() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CLE_SEANCE) || 'null');
    const lignes = (s?.lignes || []).filter((l) => E.produits.some((p) => p.id === l.pid))
      .map((l) => nouvelleLigne({ pid: l.pid, couleur: l.couleur, zones: new Set((l.zones || []).filter((z) => ZONES[z])), n: Math.max(1, Math.min(999, +l.n || 1)), faits: new Set(l.faits || []) }));
    if (!lignes.length) return false;
    Object.assign(E, {
      lignes, active: Math.max(0, Math.min(lignes.length - 1, +s.active || 0)),
      vue: s.vue === 'back' ? 'back' : 'front', rayon: s.rayon || E.rayon, olda: !!s.olda, etat: ETATS[s.etat] ? s.etat : 'ready',
      nbLogos: Math.max(1, +s.nbLogos || 1), delai: ['std', 'express', 'today'].includes(s.delai) ? s.delai : 'std', geste: Math.max(0, +s.geste || 0),
      faits: new Set(s.faits || []), copie: typeof s.copie === 'string' ? s.copie : null,
    });
    borneLogos();
    return true;
  } catch { return false; }
}

// ------------------------------------------------------------------ les gestes
// Le vêtement, sa couleur et ses emplacements ont changé : la scène, les couleurs et la liste suivent.
function redessinerReference() {
  const p = produit();
  if (p && rayonDe(p) !== E.rayon && rayonDe(p) !== 'AUTRE') { E.rayon = rayonDe(p); dessinerListe(); }
  else for (const b of document.querySelectorAll('#dq-liste [data-pid]')) b.setAttribute('aria-current', String(b.dataset.pid === L().pid));
  dessinerScene(); dessinerCouleurs();
  planifier();
}
function choisirProduit(id) {
  const p = E.produits.find((x) => x.id === id);
  if (!p) return;
  const l = L();
  l.pid = id;
  if (!p.colors?.some((c) => c.slug === l.couleur)) l.couleur = p.colors?.[0]?.slug || null;
  // Les emplacements qui n'existent pas sur ce vêtement (une manche sur un débardeur) s'effacent.
  const dispo = new Set(Object.values(FORMES[forme(p)].zones).flatMap((z) => Object.keys(z)));
  for (const z of [...l.zones]) if (!dispo.has(z)) l.zones.delete(z);
  borneLogos();
  demanderTT(p.refSupplier, { devant: true });
  redessinerReference();
}
function basculerZone(id) {
  L().faits.add(2);
  const z = L().zones;
  if (z.has(id)) z.delete(id);
  else {
    z.add(id);
    // Le grand logo couvre le devant : il remplace les petits, et inversement.
    if (id === 'grandAvant') { z.delete('coeur'); z.delete('anticoeur'); }
    if (id === 'coeur' || id === 'anticoeur') z.delete('grandAvant');
  }
  borneLogos();
  planifier();
}
const poserQte = (n) => { L().n = Math.max(1, Math.min(999, Math.floor(+n) || 1)); L().faits.add(4); planifier(); };

function activer(i) {
  if (i === E.active || !E.lignes[i]) return;
  E.active = i;
  redessinerReference();
  $('#dq-liste [aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
}
// Une référence de plus : la copie de celle qu'on règle (même vêtement, couleur, emplacements, quantité).
function ajouter() {
  if (E.lignes.length >= MAX_LIGNES) return;
  const l = L();
  const neuve = nouvelleLigne({ pid: l.pid, couleur: l.couleur, zones: new Set(l.zones), n: l.n, neuf: true });
  const avant = E.active;
  E.lignes.splice(E.active + 1, 0, neuve);
  activer(E.active + 1);
  direAjout(neuve, avant);
}
// Après un ajout : le dire, avec « Annuler » (on a touché « + » par erreur ? un doigt et c'est défait).
// Ensuite, chaque référence garde son « × » pour la retirer.
function direAjout(ligne, avant) {
  const p = produitDe(ligne);
  window.oldaMessages?.toast(`${p ? p.refSupplier || p.name : 'Référence'} ajouté au devis.`, {
    action: { label: 'Annuler', onClick: () => {
      const i = E.lignes.indexOf(ligne);
      if (i < 0 || E.lignes.length < 2) return;
      E.lignes.splice(i, 1);
      E.active = Math.max(0, Math.min(avant, E.lignes.length - 1));
      activeVue = -1; borneLogos(); redessinerReference();
    } },
  });
}
// « + » sur un vêtement de la liste : une référence de plus, avec ce vêtement (les emplacements et la
// quantité de celle qu'on règle, à confirmer : ses étapes 2 à 4 restent à faire). Tant que le devis n'a
// qu'une référence dont le vêtement n'est pas encore choisi, « + » la remplit au lieu d'en ajouter une.
function ajouterProduit(id) {
  const p = E.produits.find((x) => x.id === id);
  if (!p) return;
  if (E.lignes.length === 1 && !L().faits.has(1)) { L().faits.add(1); choisirProduit(id); return; }
  if (E.lignes.length >= MAX_LIGNES) { window.oldaMessages?.toast(`${MAX_LIGNES} références au plus dans un devis.`, { erreur: true }); return; }
  const l = L();
  const neuve = nouvelleLigne({ pid: id, couleur: p.colors?.[0]?.slug || null, zones: new Set(l.zones), n: l.n, neuf: true, faits: new Set([1]) });
  const avant = E.active;
  E.lignes.push(neuve);
  E.active = E.lignes.length - 1;
  choisirProduit(id);
  requestAnimationFrame(() => $('#dq-refs .dq-ref:last-child')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
  direAjout(neuve, avant);
}
function retirer(i) {
  if (E.lignes.length < 2 || !E.lignes[i]) return;
  const [l] = E.lignes.splice(i, 1);
  const activeAvant = E.active;
  E.active = Math.max(0, Math.min(i, E.lignes.length - 1));
  activeVue = -1;
  borneLogos();
  redessinerReference();
  const nom = `${nomRef(l)}${couleurDe(l) ? ' ' + couleurDe(l).label : ''}`;
  window.oldaMessages?.toast(`${nom} retiré du devis.`, {
    action: { label: 'Annuler', onClick: () => { E.lignes.splice(i, 0, l); E.active = activeAvant; activeVue = -1; redessinerReference(); } },
  });
}

function nouveau() {
  Object.assign(E, ARRIERE());
  const d = E.produits.find((p) => p.refSupplier === 'NS300') || E.produits.find((p) => rayonDe(p) === 'HOMME' && p.type === 'T-shirt') || E.produits[0];
  E.lignes = [nouvelleLigne(d ? { pid: d.id, couleur: d.colors?.[0]?.slug || null } : {})];
  if (d) E.rayon = rayonDe(d);
  activeVue = -1;
  $('#dq-geste').value = '';
  planifier({ tout: true });
  $('#dq-liste [aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
}

async function copier({ quandMeme = false } = {}) {
  if (!R || R.vide || R.horsGrille) { window.oldaMessages?.toast('Rien à copier : le prix n’est pas encore calculé.', { erreur: true }); return; }
  // Une étape oubliée : on le dit, et on laisse copier quand même (la vendeuse sait ce qu'elle fait).
  const reste = etapeCourante();
  if (!quandMeme && reste && reste.n < 7) {
    window.oldaMessages?.toast(`Étape ${reste.n} pas encore faite${reste.ligne != null ? ` (référence ${reste.ligne + 1})` : ''} : ${texteEtape(reste.n).replace(/^./, (x) => x.toLowerCase())}`,
      { action: { label: 'Copier quand même', onClick: () => copier({ quandMeme: true }) } });
    return;
  }
  const texte = texteEbp(R);
  try { await navigator.clipboard.writeText(texte); }
  catch {
    // Presse-papiers refusé : l'ancienne voie, par un champ caché.
    const c = document.createElement('textarea');
    c.value = texte; c.style.cssText = 'position:fixed;opacity:0;left:-999px'; document.body.appendChild(c); c.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* refusé */ }
    c.remove();
    if (!ok) { window.oldaMessages?.toast('Copie impossible : le presse-papiers est refusé.', { erreur: true }); return; }
  }
  E.copie = JSON.stringify(contenu());
  planifier();
  window.oldaMessages?.toast('Détail copié — collez-le dans EBP.');
}

function ouvrirDetail() {
  if (!R || !E.lignes.some(produitDe)) return;
  $('#dq-geste').value = E.geste || '';
  dessinerDetail();
  const d = $('#dq-detail');
  if (!d.open) d.showModal();
}
function dessinerDetail() {
  if (!R || !E.lignes.some(produitDe)) return;
  const ligne = (a, b, cl = '') => `<div class="dq-ligne ${cl}"><span>${a}</span><span>${b}</span></div>`;
  const montant = (l) => (l.total == null ? esc(l.note) : (l.total < 0 ? '− ' : '') + esc(euros(Math.abs(l.total))));
  let h = '<div class="dq-lignes">';
  for (const a of R.articles) {
    h += ligne(`${esc(a.titre)} — ${pluriel(a.n, 'pièce')}`, a.unit != null ? esc(euros(a.net)) : '', 'dq-ligne--titre');
    for (const l of a.lignes) h += ligne(`${esc(l.libelle)}${l.unite != null && a.n > 1 ? ` <i>× ${a.n}</i>` : ''}`, montant(l), (l.total != null && l.total < 0 ? 'dq-ligne--moins ' : '') + (l.total == null ? 'dq-ligne--devis' : ''));
    if (a.note) h += ligne(esc(a.note), '', 'dq-ligne--devis');
  }
  if (R.graphiques.length) {
    h += ligne('Préparation graphique', '', 'dq-ligne--titre');
    for (const g of R.graphiques) h += ligne(`${esc(g.nom)} <i>· ${esc(ETATS[g.etat].toLowerCase())}</i>`, g.montant == null ? 'sur devis' : esc(euros(g.montant)), g.montant == null ? 'dq-ligne--devis' : '');
  }
  if (R.geste) h += ligne('Geste commercial', `− ${esc(euros(R.geste))}`, 'dq-ligne--moins');
  if (R.supplement) h += ligne(`Délai ${esc(DELAIS(E.T)[R.delai][0])}`, esc(euros(R.supplement)));
  if (R.arrondi > 0) h += ligne('Arrondi commande', esc(euros(R.arrondi)));
  h += ligne(R.provisoire ? 'Sous-total provisoire TTC' : 'Total TTC', esc(euros(R.total)), 'dq-ligne--total');
  h += '</div>';
  $('#dq-detail-corps').innerHTML = h;
}

// LE TIROIR DES VÊTEMENTS : sur un écran étroit et bas (le cadre du Dashboard en portrait), la colonne de
// gauche glisse par-dessus le canvas ; on l'ouvre en touchant le nom du vêtement.
const enTiroir = matchMedia('(max-width: 960px) and (max-height: 1000px) and (min-width: 600px)');
function tiroir(ouvert) {
  document.body.classList.toggle('dq-tiroir', ouvert);
  if (ouvert) $('#dq-liste [aria-current="true"]')?.scrollIntoView({ block: 'center' });
}

// ------------------------------------------------------------------ les écouteurs
function brancher() {
  $('#dq-ajouter').addEventListener('click', ajouter);
  $('#dq-refs').addEventListener('click', (e) => {
    const x = e.target.closest('[data-retirer]');
    if (x) { retirer(+x.dataset.retirer); return; }
    const b = e.target.closest('[data-ref]');
    if (!b) return;
    const i = +b.dataset.ref;
    if (i !== E.active) { activer(i); return; }
    // La référence qu'on règle, touchée encore : changer de vêtement.
    if (enTiroir.matches) tiroir(!document.body.classList.contains('dq-tiroir'));
    else $('#dq-liste [aria-current="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  $('#dq-voile').addEventListener('click', () => tiroir(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('dq-tiroir')) tiroir(false); });
  enTiroir.addEventListener('change', () => tiroir(false));
  // La tablette tourne : la référence qu'on règle revient au milieu de sa rangée.
  addEventListener('resize', () => { activeVue = -1; planifier(); });
  $('#dq-liste').addEventListener('click', (e) => {
    const a = e.target.closest('[data-ajout]');
    if (a) { ajouterProduit(a.dataset.ajout); tiroir(false); return; }
    const b = e.target.closest('[data-pid]');
    if (b) { L().faits.add(1); choisirProduit(b.dataset.pid); tiroir(false); }
  });
  $('#dq-rayons').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rayon]');
    if (!b) return;
    E.rayon = b.dataset.rayon;
    dessinerListe();
    $('#dq-liste').scrollTop = 0;
  });
  $('#dq-scene').addEventListener('click', (e) => { const b = e.target.closest('[data-zone]'); if (b) basculerZone(b.dataset.zone); });
  document.querySelector('.dq-seg--vue').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vue]');
    if (!b || b.dataset.vue === E.vue) return;
    E.vue = b.dataset.vue;
    dessinerScene(); planifier();
  });
  $('#dq-couleurs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-couleur]');
    if (!b) return;
    L().couleur = b.dataset.couleur;
    L().faits.add(3);
    for (const x of document.querySelectorAll('.dq-pastille')) x.setAttribute('aria-pressed', String(x === b));
    const hex = couleur()?.hex || '#d6dde3';
    $('.dq-tissu')?.setAttribute('fill', hex);
    const trait = sombre(hex) ? 'rgba(255,255,255,.28)' : 'rgba(32,41,48,.22)';
    for (const x of document.querySelectorAll('.dq-trait, .dq-pli')) x.style.stroke = trait;
    $('#dq-scene').classList.toggle('dq-scene--sombre', sombre(hex));
    planifier();
  });
  $('#dq-echelle').addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) poserQte(b.dataset.n); });

  // La quantité : les boutons, ou le clavier (chiffres seulement).
  $('#dq-reglages').addEventListener('click', (e) => {
    const q = e.target.closest('[data-qte]');
    if (q) { poserQte(L().n + +q.dataset.qte); return; }
    const o = e.target.closest('[data-olda]');
    if (o) { E.olda = o.dataset.olda === '1'; E.faits.add(6); planifier(); return; }
    const d = e.target.closest('[data-d]');
    if (d) { E.delai = d.dataset.d; E.faits.add(5); for (const x of $('#dq-delais').children) x.setAttribute('aria-checked', String(x === d)); planifier(); return; }
    const s = e.target.closest('[data-etat]');
    if (s) { E.etat = s.dataset.etat; E.faits.add(6); planifier(); return; }
    const l = e.target.closest('[data-logos]');
    if (l) { E.faits.add(6); E.nbLogos = Math.max(1, Math.min(posees(), E.nbLogos + +l.dataset.logos)); planifier(); }
  });
  const qte = $('#dq-qte');
  qte.addEventListener('focus', () => qte.select());
  qte.addEventListener('input', () => {
    L().faits.add(4);
    const v = qte.value.replace(/\D/g, '').slice(0, 3);
    if (qte.value !== v) qte.value = v;
    if (v) { L().n = Math.max(1, +v); planifier(); }
  });
  qte.addEventListener('blur', () => { if (!qte.value || +qte.value < 1) qte.value = L().n = 1; planifier(); });
  qte.addEventListener('keydown', (e) => { if (e.key === 'Enter') qte.blur(); });
  const geste = $('#dq-geste');
  geste.addEventListener('focus', () => geste.select());
  geste.addEventListener('input', () => {
    const v = geste.value.replace(/\D/g, '').slice(0, 4);
    if (geste.value !== v) geste.value = v;
    E.geste = +v || 0;
    R = calculer(entree());
    dessinerDetail();
    planifier();
  });
  geste.addEventListener('keydown', (e) => { if (e.key === 'Enter') geste.blur(); });

  $('#dq-total').addEventListener('click', ouvrirDetail);
  $('#dq-nouveau').addEventListener('click', nouveau);
  $('#dq-copier').addEventListener('click', () => copier());
  $('#dq-detail-copier').addEventListener('click', () => copier());
  const d = $('#dq-detail');
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-fermer]')) d.close(); });

  // Les tarifs restent à jour : toutes les 10 minutes, et au réveil de la tablette.
  const rafraichir = () => charger({ catalogue: false }).then(() => planifier({ delais: true, liste: true })).catch(() => { E.connecte = false; planifier(); });
  setInterval(() => { if (!document.hidden) rafraichir(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - E.misAJour > 60e3) rafraichir(); });
  addEventListener('online', rafraichir);
  addEventListener('offline', () => { E.connecte = false; planifier(); });
}

// ------------------------------------------------------------------ le démarrage
function ecranErreur(e) {
  const ferme = e?.statut === 401 || e?.statut === 403 || e?.statut === 404;
  $('#dq-note-liste').textContent = '';
  $('#dq-liste').innerHTML = ferme
    ? '<p class="dq-vide"><b>BAT Studio ne répond pas ici</b>Ouvrez Devis rapide depuis le Dashboard : <a href="https://olda.myolda.com/devis/">olda.myolda.com</a>.</p>'
    : '<p class="dq-vide"><b>Connexion impossible</b>Les tarifs de BAT Studio ne sont pas joignables.<br><br><button type="button" class="olda-btn olda-btn--secondaire" id="dq-reessayer">Réessayer</button></p>';
  $('#dq-reessayer')?.addEventListener('click', demarrer);
}

async function demarrer() {
  $('#dq-note-liste').textContent = 'Chargement…';
  const cache = lireCache();
  // Le cache d'abord : l'écran s'ouvre sur les derniers tarifs, l'API les remplace dans la foulée.
  if (cache?.produits?.length && !E.produits.length) {
    appliquer(cache);
    lancer();
  }
  try {
    await charger();
    if (!$('#dq-liste [data-pid]')) lancer();
    else if (!produit()) nouveau();
    else { dessinerListe(); planifier({ tout: true }); }
  } catch (e) {
    if (!E.produits.length) { ecranErreur(e); return; }
    E.connecte = false;
  }
  precharger();
  planifier({ tout: true });
}
let lance = false;
function lancer() {
  if (lance) return;
  lance = true;
  if (!restaurer()) nouveau(); else planifier({ tout: true });
  precharger();
}

lireTT();
brancher();
demarrer();
