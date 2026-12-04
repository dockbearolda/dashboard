// LE MOTEUR DU DEVIS RAPIDE (03/12/2026) — pour la tablette du comptoir.
//
// Les règles du prix en direct de BAT Studio (src/js/prixdirect.js, V16 de la direction), recopiées ici
// pour une appli à part, sans BAT : des références (vêtement, couleur, quantité, emplacements de logo).
// Mêmes tarifs (settings.json de BAT Studio, clé `tarifs`, lu par son API), mêmes règles, mêmes
// arrondis : le prix dit au comptoir est celui que le BAT affichera. Une règle qui change là-bas doit
// changer ici.
//
// Module pur : ni DOM, ni réseau. L'écran lui passe ce qu'il a lu de l'API (tarifs, TopTex).
//
// LES RÈGLES (réponses de la direction du 03/12/2026) :
//   · un petit logo (≤ 10 × 10 cm) est au prix du cœur, où qu'il soit (devant, nuque, manche) ;
//   · un grand logo : grand avant devant, grand dos derrière (OLDA : + 6 €) ;
//   · deux logos devant (cœur et anti-cœur) = deux prix ;
//   · forfait cœur/grand avant + grand dos personnel ;
//   · un textile sans revente : coût rendu Saint-Martin × 4,5, TGCA comprise ;
//   · remise quantité par paliers (textile et marquage séparés), arrondi à l'euro supérieur ;
//   · préparation graphique une fois par logo ; délai express +10 %, jour J +20 % ;
//   · pochettes, totes, casquettes : sur devis.

// ------------------------------------------------------------------ tarifs
export const TARIFS_V16 = {
  heart: 8, large: 17, back: 17, olda: 6,
  combo: 22, largeCombo: 29,
  kidHeart: 7, kidLarge: 15, kidBack: 17, kidCombo: 20, kidLargeCombo: 26,
  babyHeart: null, babyLarge: null, babyBack: null, babyCombo: null, babyLargeCombo: null,
  lycraHeart: 8, lycraBack: 17, lycraCombo: 17, lycraLargeCombo: 27,
  existing: 3, existingExtra: 2, ready: 5, readyExtra: 3, simple: 10, simpleExtra: 5,
  stdDays: 5, expressDays: 3, expressPct: 10, expressMin: 5, todayPct: 20, todayMin: 10,
  dt2: 5, dm2: 10, dt5: 10, dm5: 15, dt10: 15, dm10: 25, dt20: 20, dm20: 30, dt30: 25, dm30: 35, dt50: 30, dm50: 40,
  seuilCoeur: 10,
  coefTextile: 4.5,
  airRate: 9,
  revente: { ns300: 18, ns307: 12, ns342: 22, ns332: 28, lycraparagon: 32, paragon210: 32 },
  achat: {}, fret: {},
};
export const PALIERS = [2, 5, 10, 20, 30, 50];
export const TGCA_V16 = 4;

const copie = (x) => JSON.parse(JSON.stringify(x));
// Les tarifs du moment : ceux du V16, et par-dessus l'écart que la direction a écrit (settings.tarifs).
export function lireTarifs(ecart) {
  const t = ecart && typeof ecart === 'object' ? ecart : {};
  return { ...copie(TARIFS_V16), ...t, revente: { ...TARIFS_V16.revente, ...(t.revente || {}) }, achat: { ...(t.achat || {}) }, fret: { ...(t.fret || {}) } };
}
// La TGCA (%) : le réglage de la rentabilité (settings.rentabilite.tax), sinon celle du V16.
export const lireTgca = (rentabilite) => { const v = rentabilite?.tax; return v !== '' && v != null && Number.isFinite(+v) ? +v : TGCA_V16; };

export const refKey = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// Achat et fret HT par pièce, du classeur du V16 (fret maritime estimé).
const COUTS_V16 = {
  ns300: [4.05, 1.14], k3025: [2.81, 1.06], cgtu01t: [2.42, 1.14], ns352: [5.5, 1.53], ns332: [6.51, 1.93], ns308: [10.95, 2.78],
  cgtm044: [2.86, 1.14], ns345: [3.65, 1.27], k357: [4.42, 1.28], ns305: [4.87, 1.33], k3022: [2.46, 1.14], k3008: [4.9, 1.86],
  pa438: [2.66, 1.06], k3028: [2.81, 1.06], pa479: [3.53, 1.09], k3023: [2.46, 1.14], paragon210: [7.65, 0.35], k3032: [3.58, 1.14],
  cgtu05t: [3.51, 1.14], wk207: [6.62, 1.36], sp325: [10.07, 1.14], ns342: [5.55, 0.9], ns313: [5.22, 1.35], ns309: [5.15, 1.14],
  ns334: [4.81, 1.14], ns324: [4.05, 0.95], cgtw045: [3.13, 1.14], ns307: [3.37, 0.72], pa445: [2.43, 0.64], k3027: [2.02, 1.14],
  k831: [4.13, 0.5], k837: [4.48, 0.47], ki3210: [2.23, 0.4], ns401: [18.22, 5.1], ns400: [13.46, 3.73], ns200: [8.6, 1.74],
};
export function coutV16(ref) {
  const k = refKey(ref);
  if (/paragon|lycra/.test(k)) return COUTS_V16.paragon210;
  return COUTS_V16[k] || COUTS_V16[k.replace(/ic$/, '')] || COUTS_V16[k.replace(/c$/, '')] || null;
}

// Le coût rendu Saint-Martin d'une pièce : l'achat (la saisie de la direction, sinon TopTex, sinon le V16)
// et le fret (la saisie, sinon le poids TopTex × le tarif au kilo, sinon l'estimation du V16).
// `tt` : ce que TopTex a répondu pour cette référence { prix, poids, etat: 'attente' | 'ok' | 'absent' }.
export function coutTextile(ref, t, tt) {
  const k = refKey(ref);
  const v16 = coutV16(ref);
  const saisi = t.achat?.[k];
  const fretSaisi = t.fret?.[k];
  if (Number.isFinite(saisi) && Number.isFinite(fretSaisi)) return { achat: saisi, fret: fretSaisi, attente: false };
  const poids = tt?.poids ?? null;
  const fret = Number.isFinite(fretSaisi) ? fretSaisi : poids ? Math.round(poids * t.airRate / 10) / 100 : v16 ? v16[1] : null;
  const attente = tt?.etat === 'attente';
  if (Number.isFinite(saisi)) return { achat: saisi, fret, attente };
  if (tt?.etat === 'ok') return { achat: tt.prix, fret, attente };
  if (v16) return { achat: v16[0], fret, attente };
  return { achat: null, fret, attente };
}

const euroUp = (n) => Math.ceil(n - 1e-9);

// La revente TTC d'un textile vierge : la grille de la direction, sinon son coût rendu × le coefficient,
// TGCA comprise, à l'euro supérieur.
export function reventeTextile(ref, t, tt, tgca = TGCA_V16) {
  const k = refKey(ref);
  if (Number.isFinite(t.revente[k])) return { prix: t.revente[k], source: 'grille', attente: false };
  const c = coutTextile(ref, t, tt);
  if (c.achat == null || c.fret == null) return { prix: null, attente: c.attente };
  return { prix: euroUp((c.achat + c.fret) * t.coefTextile * (1 + tgca / 100)), source: 'coef', attente: c.attente };
}
// Une référence qui demande TopTex pour être chiffrée (pas de revente en grille, ni achat et fret saisis).
export function demandeTopTex(ref, t) {
  const k = refKey(ref);
  if (Number.isFinite(t.revente[k])) return false;
  return !(Number.isFinite(t.achat?.[k]) && Number.isFinite(t.fret?.[k]));
}

// Le rayon d'un vêtement, pour sa grille : bébé, enfant ou adulte.
export function rayon(p) {
  const cat = String(p?.category || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const nom = `${p?.name || ''} ${p?.type || ''} ${p?.designation || ''}`;
  if (cat === 'BEBE' || /b[ée]b[ée]|baby/i.test(nom)) return 'bebe';
  if (cat === 'ENFANT' || /enfant|kid/i.test(nom)) return 'enfant';
  return 'adulte';
}
// Pochettes, totes, casquettes : sur devis (la grille ne connaît que les hauts textiles).
export const horsGrille = (p) => p.type === 'Pochette' || p.type === 'Tote bag' || ['POCHETTE', 'AUTRE'].includes(p.category) || p.sleeveType === 'none';

// ------------------------------------------------------------------ les emplacements
// Un petit logo est au prix du cœur, un grand est un grand avant ou un grand dos.
export const ZONES = {
  coeur: { face: 'front', petit: true, nom: 'Cœur' },
  anticoeur: { face: 'front', petit: true, nom: 'Anti-cœur' },
  grandAvant: { face: 'front', petit: false, nom: 'Grand avant' },
  mancheG: { face: 'sideLeft', petit: true, nom: 'Manche gauche' },
  mancheD: { face: 'sideRight', petit: true, nom: 'Manche droite' },
  nuque: { face: 'back', petit: true, nom: 'Petit dos' },
  grandDos: { face: 'back', petit: false, nom: 'Grand dos' },
};
const ORDRE_FACES = ['front', 'back', 'sideLeft', 'sideRight'];
export const ETATS = { existing: 'Déjà chez OLDA', ready: 'Prêt', simple: 'À retoucher', complex: 'À créer' };
export const DELAIS = (t) => ({ std: ['Standard', `${t.stdDays} jours`], express: ['Express', `+${t.expressPct} %`], today: ['Jour J', `+${t.todayPct} %`] });
export const NOTE_RETOUCHE = 'Si le fichier n’est pas parfait : reprise HD sur devis';

// Le prix d'un emplacement, seul (ce que la tablette affiche sur le vêtement).
export function prixZone(id, produit, t, olda = false) {
  const z = ZONES[id];
  if (!z || horsGrille(produit)) return null;
  const r = rayon(produit);
  const k = refKey(produit.refSupplier);
  const lycra = /paragon|lycra/.test(k);
  const prixDe = (adulte, enfant, bebe, lyc) => (r === 'bebe' ? t[bebe] ?? t[enfant] : r === 'enfant' ? t[enfant] : lycra && lyc ? t[lyc] : t[adulte]);
  const heart = prixDe('heart', 'kidHeart', 'babyHeart', 'lycraHeart');
  if (z.petit) return heart;
  if (z.face === 'front') return prixDe('large', 'kidLarge', 'babyLarge', null);
  return olda ? t.back + t.olda : prixDe('back', 'kidBack', 'babyBack', 'lycraBack');
}

// ------------------------------------------------------------------ calcul
function palier(n, t) {
  const k = PALIERS.filter((x) => n >= x).pop();
  return { t: k ? t['dt' + k] : 0, m: k ? t['dm' + k] : 0 };
}
// Un prix unitaire ne peut pas faire baisser le total quand la quantité monte.
function prixSerie(textile, marques, n, t) {
  const base = euroUp(textile + marques);
  let unit = base, last = 0;
  for (let i = 1; i <= Math.min(n, 99); i++) {
    const r = palier(i, t);
    unit = Math.max(euroUp(textile * (1 - r.t / 100) + marques * (1 - r.m / 100)), euroUp(last / i));
    last = unit * i;
  }
  return { unit, base, ...palier(n, t) };
}

// Le logo d'un emplacement : ce que la référence en dit, sinon l'ancienne forme (olda / etat pour tous).
const typeLogo = (dit, olda, etat) => (dit === 'olda' || ETATS[dit] ? dit : olda ? 'olda' : ETATS[etat] ? etat : 'ready');

// `entree` : {
//   lignes  : les références du devis, chacune {
//     id, produit : { refSupplier, category, type, name, sleeveType } — une fiche du catalogue de BAT Studio
//     couleur : son nom (pour le titre), n : nombre de pièces, zones : ['coeur', 'grandDos', …],
//     tt : ce que TopTex a répondu pour cette référence
//   }
//   (une seule référence : `produit`, `n`, `zones`, `tt` directement dans `entree`)
//   Chaque référence dit, PAR EMPLACEMENT, quel logo y va (`logos`, 04/12/2026) :
//     logos : { coeur: 'olda', grandDos: 'ready', … } — 'olda' = logo de la collection (rien à préparer) ;
//             sinon un logo du client, dans l'état de son fichier : 'existing' | 'ready' | 'simple' | 'complex'
//   nbLogos : combien de logos différents parmi ceux du client (la préparation est facturée une fois par logo) :
//             au moins un par état, au plus un par emplacement
//   olda, etat : l'ancienne forme, pour tous les emplacements à la fois — sert quand `logos` ne dit rien
//   montantCreation : le montant validé par l'atelier quand le logo est « à créer »
//   delai   : 'std' | 'express' | 'today'
//   geste   : remise commerciale en euros
//   tarifs, tgca
// }
// Chaque référence a son total (`articles[i].net` : textile et marquage, remise comprise) ; la
// préparation graphique, le geste et le délai se comptent une fois, pour tout le devis.
export function calculer(entree) {
  const { olda = false, nbLogos = 1, etat = 'ready', montantCreation = null, delai = 'std', geste = 0, tgca = TGCA_V16 } = entree;
  const t = entree.tarifs || lireTarifs();
  const lignes = Array.isArray(entree.lignes) ? entree.lignes : [{ produit: entree.produit, n: entree.n, zones: entree.zones, tt: entree.tt }];
  let provisoire = false, pro = false, enAttente = false;
  const articles = [], series = [];
  const parEtat = {};          // les emplacements du client, par état de fichier, dans tout le devis
  const persoIds = new Set();  // les emplacements (différents) qui portent un logo du client

  for (const l of lignes) {
    const p = l.produit || null;
    const n = Math.max(0, +l.n || 0);
    const ref = String(p?.refSupplier || p?.name || '').trim();
    const art = { id: l.id, titre: [ref || 'Article', l.couleur].filter(Boolean).join(' '), n, lignes: [], goods: 0, remise: 0, unit: null, net: 0, note: '', horsGrille: !!p && horsGrille(p), cumul: 0 };
    articles.push(art);
    const choisies = new Set((l.zones || []).filter((z) => ZONES[z]));
    const logos = {};
    for (const z of choisies) logos[z] = typeLogo(l.logos?.[z], olda, etat);
    // Un logo posé se prépare, même sur un article hors grille (comme le BAT ; le total reste « sur devis »).
    if (p && n > 0) for (const z of choisies) if (logos[z] !== 'olda') { parEtat[logos[z]] = (parEtat[logos[z]] || 0) + 1; persoIds.add(z); }
    const s = articleSerie(art, p, n, choisies, { t, tt: l.tt, tgca, logos });
    provisoire ||= s.provisoire; enAttente ||= s.enAttente;
    if (s.serie) series.push({ ...s.serie, cle: `${refKey(ref)}|${[...choisies].sort().map((z) => `${z}:${logos[z]}`).join(',')}`, art });
  }

  // LA PRÉPARATION GRAPHIQUE : une fois par logo pour tout le devis ; le premier de chaque sorte au plein tarif.
  // Chaque état de fichier a au moins un logo ; les logos « différents » en plus vont, dans l'ordre, aux états
  // qui ont plusieurs emplacements.
  const graphiques = [];
  const etats = Object.keys(ETATS).filter((e) => parEtat[e]);
  const posees = etats.reduce((s, e) => s + parEtat[e], 0);
  const k = posees ? Math.max(etats.length, Math.min(Math.floor(+nbLogos) || 1, posees)) : 0;
  if (k) {
    const nb = Object.fromEntries(etats.map((e) => [e, 1]));
    for (let reste = k - etats.length, avance = true; reste > 0 && avance;) {
      avance = false;
      for (const e of etats) if (reste > 0 && nb[e] < parEtat[e]) { nb[e]++; reste--; avance = true; }
    }
    const tarifEtat = { existing: [t.existing, t.existingExtra], ready: [t.ready, t.readyExtra], simple: [t.simple, t.simpleExtra] };
    for (const e of etats) {
      for (let i = 0; i < nb[e]; i++) {
        const g = { nom: k > 1 ? `Logo ${graphiques.length + 1}` : 'Logo', etat: e, montant: null };
        if (e === 'complex') {
          const m = +montantCreation;
          // « À créer » : un seul montant validé par l'atelier, pour l'ensemble des logos à créer.
          g.montant = i === 0 && Number.isFinite(m) && m > 0 ? m : (i === 0 ? null : 0);
          if (i === 0 && g.montant == null) provisoire = true;
        } else {
          const [premier, suivant] = tarifEtat[e];
          g.montant = i === 0 ? premier : suivant;
        }
        graphiques.push(g);
      }
    }
  }

  // LA REMISE QUANTITÉ, PAR SÉRIE (comme le BAT) : les références du même textile qui portent les mêmes
  // logos s'additionnent, quelle que soit la couleur du vêtement. Au comptoir, « les mêmes logos » = les
  // mêmes emplacements ; si la vendeuse a dit plus de logos différents qu'il n'y a d'emplacements, les
  // références n'ont pas toutes le même logo : chacune garde sa remise.
  const memesLogos = k <= persoIds.size;
  const parSerie = new Map();
  for (const s of series) { if (!memesLogos) s.cle += '|' + articles.indexOf(s.art); parSerie.set(s.cle, (parSerie.get(s.cle) || 0) + s.art.n); }
  for (const { art, tp, marques, cle } of series) {
    const N = parSerie.get(cle);
    if (N >= 100) pro = true;
    const brut = tp + marques;
    const arrondi = Math.round((euroUp(brut) * art.n - brut * art.n) * 100) / 100;
    if (arrondi > 0) art.lignes.push({ libelle: 'Arrondi tarif', unite: null, total: arrondi, note: '' });
    art.goods = brut * art.n + Math.max(0, arrondi);
    const s = prixSerie(tp, marques, N, t);
    art.unit = s.unit;
    art.remise = Math.max(0, (s.base - s.unit) * art.n);
    art.cumul = N > art.n ? N : 0;
    if (art.remise) art.lignes.push({ libelle: `Remise quantité (−${s.t} % / −${s.m} %)${art.cumul ? ` · ${art.cumul} pièces cumulées` : ''}`, unite: null, total: -art.remise, note: '' });
    art.net = art.goods - art.remise;
    art.palier = { t: s.t, m: s.m };
  }
  const graphisme = graphiques.reduce((s, g) => s + (g.montant || 0), 0);

  const goods = articles.reduce((s, a) => s + a.goods, 0);
  const remise = articles.reduce((s, a) => s + a.remise, 0);
  const sub = goods + graphisme;
  const gesteOk = Math.min(Math.max(0, sub - remise), Math.max(0, +geste || 0));
  const net = sub - remise - gesteOk;
  const d = ['std', 'express', 'today'].includes(delai) ? delai : 'std';
  const supplement = !goods ? 0 : euroUp(d === 'express' ? Math.max(t.expressMin, net * t.expressPct / 100) : d === 'today' ? Math.max(t.todayMin, net * t.todayPct / 100) : 0);
  const total = Math.max(0, euroUp(net + supplement));
  const arrondi = Math.round((total - net - supplement) * 100) / 100;
  const pieces = articles.reduce((s, a) => s + a.n, 0);
  return { article: articles[0], articles, graphiques, goods, graphisme, remise, geste: gesteOk, supplement, arrondi, total, pieces, delai: d, provisoire, enAttente, pro, vide: !goods && !graphisme, horsGrille: articles.some((a) => a.horsGrille), tarifs: t };
}

// Une référence : son textile et ses marquages, ligne par ligne ; `serie` = ce qu'il faut pour la remise.
function articleSerie(art, p, n, choisies, { t, tt, tgca, logos }) {
  let provisoire = false, enAttente = false;
  if (!p) { art.note = 'Produit à choisir'; return { provisoire: true }; }
  if (!(n > 0)) { art.note = 'Quantités à saisir'; return { provisoire: true }; }
  const ref = String(p.refSupplier || p.name || '').trim();
  const ligne = (libelle, unite, { note = '', zone = null } = {}) => art.lignes.push({ libelle, unite, total: unite == null ? null : unite * n, note, zone });
  if (horsGrille(p)) { ligne(`${ref} — hors grille`, null, { note: 'sur devis' }); return { provisoire: true }; }
  const v = reventeTextile(ref, t, tt, tgca);
  const tp = v.prix;
  if (tp == null) { ligne(`Textile ${ref}`, null, { note: v.attente ? 'prix TopTex en cours…' : 'revente à renseigner' }); provisoire = true; }
  else ligne(v.source === 'coef' ? `Textile ${ref} · coût × ${String(t.coefTextile).replace('.', ',')}` : `Textile ${ref}`, tp);
  enAttente = !!v.attente;

  const r = rayon(p), k = refKey(ref), lycra = /paragon|lycra/.test(k);
  const prixDe = (adulte, enfant, bebe, lyc) => (r === 'bebe' ? t[bebe] ?? t[enfant] : r === 'enfant' ? t[enfant] : lycra && lyc ? t[lyc] : t[adulte]);
  const heart = prixDe('heart', 'kidHeart', 'babyHeart', 'lycraHeart');
  const large = prixDe('large', 'kidLarge', 'babyLarge', null);
  const back = prixDe('back', 'kidBack', 'babyBack', 'lycraBack');
  const combo = prixDe('combo', 'kidCombo', 'babyCombo', 'lycraCombo');
  const largeCombo = prixDe('largeCombo', 'kidLargeCombo', 'babyLargeCombo', 'lycraLargeCombo');
  const collection = t.back + t.olda;

  let frontPerso = null, backPerso = false, marques = 0;
  const ordonnees = [...choisies].sort((a, b) => ORDRE_FACES.indexOf(ZONES[a].face) - ORDRE_FACES.indexOf(ZONES[b].face));
  for (const id of ordonnees) {
    const { face: f, petit } = ZONES[id];
    const olda = logos[id] === 'olda';
    if (petit) {
      const manche = f === 'sideLeft' || f === 'sideRight';
      ligne(manche ? (f === 'sideLeft' ? 'Manche gauche' : 'Manche droite') : f === 'back' ? 'Petit logo dos' : ZONES[id].nom, heart, { zone: id });
      marques += heart;
      if (!olda && f === 'front' && !frontPerso) frontPerso = 'heart';
    } else if (f === 'front') {
      ligne('Grand avant', large, { zone: id });
      marques += large;
      if (!olda && !frontPerso) frontPerso = 'large';
    } else {
      ligne(olda ? 'Grand dos OLDA' : 'Grand dos personnel', olda ? collection : back, { zone: id });
      marques += olda ? collection : back;
      if (!olda) backPerso = true;
    }
  }
  if (frontPerso && backPerso) {
    const rem = Math.max(0, frontPerso === 'heart' ? heart + back - combo : large + back - largeCombo);
    if (rem) { ligne(`Forfait ${frontPerso === 'heart' ? 'cœur + dos' : 'grand avant + dos'}`, -rem); marques -= rem; }
  }
  return { provisoire, enAttente, serie: tp == null ? null : { tp, marques: Math.max(0, marques) } };
}

// La dégressivité d'un coup d'œil : le prix la pièce d'une référence, à chaque palier de quantité.
// C'est ce que ces pièces ajoutent au devis (préparation, délai et remises cumulées compris) : avec une
// seule référence, le total divisé par le nombre de pièces.
export function echelle(entree, quantites = [1, 2, 5, 10, 20, 30, 50], active = 0) {
  const lignes = Array.isArray(entree.lignes) ? entree.lignes : [{ produit: entree.produit, n: entree.n, zones: entree.zones, tt: entree.tt }];
  const sans = calculer({ ...entree, lignes: lignes.filter((_, i) => i !== active) });
  return quantites.map((n) => {
    const r = calculer({ ...entree, lignes: lignes.map((l, i) => (i === active ? { ...l, n } : l)) });
    return { n, total: r.total, piece: Math.max(0, r.total - sans.total) / n, provisoire: r.provisoire };
  });
}

// ------------------------------------------------------------------ présentation
export const euros = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);

// Le détail à coller dans EBP (même texte que « Copier pour EBP » de BAT Studio).
export function texteEbp(r, { client = '' } = {}) {
  const t = r.tarifs;
  const out = ['ATELIER OLDA — DÉTAIL DU DEVIS'];
  if (client) out.push('Client : ' + client);
  out.push('Délai : ' + DELAIS(t)[r.delai][0], '');
  r.articles.forEach((a, i) => {
    out.push(`${i + 1}. ${a.titre} — ${a.n} pièce${a.n > 1 ? 's' : ''}`);
    for (const l of a.lignes.filter((x) => x.unite != null && x.unite > 0 && !/^Textile/.test(x.libelle))) out.push('   ' + l.libelle);
    for (const l of a.lignes.filter((x) => x.total == null)) out.push(`   ${l.libelle} : ${l.note}`);
    if (a.unit != null) out.push(`   ${a.n} × ${euros(a.net / a.n)} TTC = ${euros(a.net)} TTC${a.cumul ? ` (remise sur ${a.cumul} pièces cumulées)` : ''}`);
    else if (a.note) out.push('   ' + a.note);
    out.push('');
  });
  if (r.graphiques.length) {
    out.push('PRÉPARATION GRAPHIQUE — une seule fois par logo');
    for (const g of r.graphiques) {
      out.push(`• ${g.nom} (${ETATS[g.etat].toLowerCase()}) : ${g.montant == null ? 'sur devis' : euros(g.montant) + ' TTC'}`);
      if (g.etat === 'simple') out.push(`  ${NOTE_RETOUCHE}`);
    }
    out.push('');
  }
  out.push('RÉCAPITULATIF TTC', 'Textiles et marquages après dégressivité : ' + euros(r.goods - r.remise));
  if (r.graphisme) out.push('Frais graphiques : ' + euros(r.graphisme));
  if (r.remise) out.push('Économie quantité déjà incluse : ' + euros(r.remise));
  if (r.geste) out.push('Remise commerciale : − ' + euros(r.geste));
  if (r.supplement) out.push('Supplément délai : ' + euros(r.supplement));
  if (r.arrondi > 0) out.push('Arrondi commande : ' + euros(r.arrondi));
  out.push((r.provisoire ? 'SOUS-TOTAL PROVISOIRE TTC : ' : 'TOTAL TTC : ') + euros(r.total));
  return out.join('\n');
}
