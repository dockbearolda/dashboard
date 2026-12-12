#!/usr/bin/env node
// ===========================================================================
// OLDA — LE CONTRÔLE DE LA CHARTE MONTAGNE (01/12/2026, Montagne le 05/12/2026)
// ---------------------------------------------------------------------------
// Empêche une appli de sortir de la charte une fois uniformisée. La charte :
// https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu
//
// LA SOURCE EST ICI (dépôt du Dashboard), servie publiquement sur
//   https://olda-dashboard.dockbear.workers.dev/controle-charte.mjs
// Chaque appli en garde une copie dans scripts/controle-charte.mjs, lancée par
// « npm test », et la remet à jour avec « npm run charte:maj ».
//
//   node scripts/controle-charte.mjs public                 les règles de base
//   node scripts/controle-charte.mjs --montagne public      + les règles Montagne
//
// LES RÈGLES DE BASE (toutes les applis) :
//   taille de texte hors des 5 jetons (px, rem, em, %, alias…) · arrondi en dur · graisse hors
//   400/600/700 · ancien jeton · ancien nom d'appli · alert/confirm/prompt.
// LES RÈGLES MONTAGNE (une appli passée à Montagne, --montagne) :
//   couleur en dur · ombre en dur · jeton partagé redéclaré · texte coupé « … » ·
//   mode sombre · accordéon <details> (09/12/2026 : des volets dépliables sont permis DANS UNE FENÊTRE, faits de
//   boutons aria-expanded, jamais de <details> ; l'inspecteur, lui, ne se plie pas) ·
//   bouton « Nouveau … » qui n'est pas .olda-nouveau ·
//   .olda-nouveau hors de .olda-cote__tete · .olda-ajouter au pied d'une colonne (il va en haut à gauche) ·
//   référence cherchée par l'API (/api/toptex/product, /api/catalogue/reference) sans oldaArticle (article.js : recherche, couleur en menu
//   déroulant juste en dessous, repli hors API — le même flux dans toutes les applis).
// MONTAGNE V2 (12/12/2026) — elle s'adapte aux applis, elle ne les casse pas (Charlie : « ne prends aucun risque
// de détruire une appli pour imposer une caractéristique de Montagne V2 inutile ») :
//   coque manquante : chaque page porte <body class="… montagne"> (la typographie Montagne). La grille
//   .olda-coque reste conseillée pour une appli neuve (modele-montagne), jamais imposée : une appli à canevas,
//   à tableau ou à page qui défile garde sa mise en page · classe retirée en V2 (.m-ecran, .m-col, .m-centre,
//   .m-toast) · ancienne teinte V1 en dur dans une FEUILLE DE STYLE (#5b6b78, #7d8b96, #d93025 : --muted, --faint
//   et --danger ont changé) ; le JS qui dessine un PDF ou un canevas garde ses teintes · jeton partagé
//   redéclaré : la liste gagne seulement les jetons nés en V2 (--halo-…, --squelette…).
// MONTAGNE V3 (12/12/2026) — le clic droit : un écouteur « contextmenu » dans une appli qui ne charge pas
//   oldaSelection (selection.js) est signalé en CONSEIL, sans faire échouer le contrôle (les menus maison passent
//   à leur rythme). La règle : un clic droit sur un élément ouvre ses actions, chacune existe aussi sans clic droit.
//
// Exception voulue (document imprimé, dessin sur canvas, PDF, e-mail…) : écrire
// « charte-ok » en commentaire sur la même ligne, avec la raison. Un fichier
// entier hors interface : « charte-ok: fichier » dans ses 30 premières lignes.
// La barre OLDA (.ob-…, #topbar) n'est pas jugée ici : elle vient de barre.js.
// ===========================================================================

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

// Hors contrôle : les builds, les tests, la doc, et le code serveur (e-mails en
// px obligatoires : les messageries ne lisent pas les variables CSS).
const IGNORES = new Set(['node_modules', '.git', 'dist', 'dist-cf', 'build', '.wrangler', '.claude', 'coverage',
  'test', 'tests', '__tests__', 'scripts', 'fonts', 'vendor', 'docs', 'prototypes', 'server', 'worker', 'mail']);
const FICHIERS_SERVEUR = /^(server|worker)\.m?js$|\.test\.|^controle-charte\.mjs$/;
const EXTS = new Set(['.html', '.css', '.js', '.mjs', '.ts', '.tsx', '.jsx']);

const args = process.argv.slice(2);
const MONTAGNE = args.includes('--montagne');
const racines = args.filter((a) => !a.startsWith('--'));
if (!racines.length) racines.push('.');

function* fichiers(dir) {
  if (statSync(dir).isFile()) { yield dir; return; }   // un fichier précis (index.html)
  for (const nom of readdirSync(dir)) {
    if (IGNORES.has(nom) || nom.startsWith('.')) continue;
    const p = join(dir, nom);
    const s = statSync(p);
    if (s.isDirectory()) yield* fichiers(p);
    else if (EXTS.has(extname(nom)) && !/\.min\.js$/.test(nom) && !FICHIERS_SERVEUR.test(nom) && s.size < 3_000_000) yield p;
  }
}

// Retire les var(--x, 16px) : le secours d'un jeton n'est pas « en dur ».
const sansSecours = (l) => l.replace(/var\(\s*--[\w-]+\s*,[^()]*(?:\([^()]*\)[^()]*)*\)/g, 'var()');
const barre = (sel) => /\.ob-|#topbar/.test(sel);
// Une ligne qui DÉCLARE un jeton (--nom: valeur) : c'est là qu'une valeur a le droit d'être écrite.
const declareJeton = (l) => /^\s*--[\w-]+\s*:/.test(l) || /[{;]\s*--[\w-]+\s*:/.test(l);
const TAILLE_OK = /^(?:var\(--fs-(?:mini|note|texte|titre|grand)\)|inherit|0)$/;
const style = (f) => /\.(css|html)$/.test(f);   // couleurs et ombres : feuilles et pages, pas le JS qui dessine

// Les jetons d'olda.css : une appli les prend, elle ne les redéclare jamais.
const JETONS_PARTAGES = new RegExp('^\\s*--(?:' + [
  'duck', 'duck-hover', 'duck-press', 'duck-focus', 'duck-focus-rgb', 'duck-rgb', 'duck-voile', 'ink', 'ink-rgb', 'muted', 'faint',
  'line', 'line-soft', 'line-strong', 'page', 'surface', 'surface-rgb', 'glass', 'glass-strong', 'card-border', 'hover', 'press',
  'ok', 'ok-bg', 'ok-line', 'warn', 'warn-bg', 'warn-line', 'danger', 'danger-bg', 'danger-line',
  'shadow', 'shadow-hover', 'shadow-pop', 'shadow-pouce', 'ring', 'voile',
  'pilule', 'radius', 'radius-feuille', 'radius-recherche', 'radius-menu', 'radius-ligne', 'radius-champ', 'radius-mini',
  'fs-mini', 'fs-note', 'fs-texte', 'fs-titre', 'fs-grand', 'graisse-texte', 'graisse-note', 'graisse-forte',
  'marge-bulle', 'font', 'cible',
  // Montagne V2 (12/12/2026) : seulement les jetons nés en V2. Les autres (durées, écarts, colonnes…), une appli
  // autonome peut les reposer chez elle (une page client sans olda.css) : on ne l'en empêche pas.
  'halo-1', 'halo-2', 'halo-3', 'halo-4', 'squelette', 'squelette-reflet',
  // Montagne V3 (12/12/2026) : la lueur du fond et celle de l'action principale.
  'lueur-fond', 'grain', 'lueur-action', 'lueur-action-survol', 'lueur-choisi',
].join('|') + ')\\s*:');

const REGLES = [
  {
    // LES 5 TAILLES, ET RIEN D'AUTRE (07/12/2026, « normaliser les tailles de police de toutes les applis ») :
    // une taille de texte s'écrit var(--fs-mini|note|texte|titre|grand), directement. Refusés : px, rem, em,
    // %, pt, vw, small/larger…, clamp(), calc(), et un alias maison (var(--t-corps), var(--f-petit)…).
    // Restent permis : inherit, 0 (cacher le texte d'une icône).
    nom: 'taille en dur',
    conseil: 'var(--fs-mini|note|texte|titre|grand), directement — ni px, ni rem/em/%, ni alias maison',
    test(ligne) {
      if (/\bctx\.font\b|\.font\s*=|fillText|measureText/.test(ligne)) return false;   // dessin sur canvas
      const l = ligne.replace(/var\(\s*(--fs-(?:mini|note|texte|titre|grand))\s*,[^()]*\)/g, 'var($1)');   // le secours d'un jeton n'est pas « en dur »
      for (const m of l.matchAll(/font-size\s*:\s*([^;}"'`]+)/gi)) {
        const v = m[1].replace(/!important/, '').trim();
        if (v && !TAILLE_OK.test(v)) return true;
      }
      for (const m of l.matchAll(/(?<![\w-])font\s*:\s*([^;{}'"`]+)/gi)) {
        const v = m[1].replace(/\/\s*\S+/, ' ');   // sans l'interligne « /1.2 », « /20px »
        if (/(?<![\w.$-])\d*\.?\d+(?:px|rem|em|pt|%|vw|vh)\b|(?<![\w.-])(?:xx?-small|small|medium|x{0,2}-?large|smaller|larger)(?![\w.-])|var\(--(?!fs-|graisse-|font\b)[\w-]+\)\s+var\(--font\)/i.test(v)) return true;
      }
      return /fontSize\s*[:=]\s*['"`]?\d*\.?\d+(px|rem|em)?['"`]?\s*[,};]/.test(l);
    },
  },
  {
    nom: 'alias de taille',
    conseil: 'pas de second nom pour une taille : écrire var(--fs-…) là où on s\'en sert',
    test: (ligne) => /--(?!fs-)[\w-]+\s*:\s*var\(--fs-(?:mini|note|texte|titre|grand)\)/.test(ligne),
  },
  {
    nom: 'arrondi en dur',
    conseil: 'var(--pilule|radius-feuille|radius|radius-menu|radius-ligne|radius-champ|radius-mini), 50 % ou ≤ 4 px',
    test(ligne, sel) {
      if (barre(sel)) return false;
      const m = sansSecours(ligne).match(/border-radius\s*:\s*([^;}'"`]+)/i);
      return !!m && /(?<![\w.-])(?:[5-9]|\d{2,})(?:\.\d+)?px/.test(m[1]);
    },
  },
  {
    nom: 'graisse hors charte',
    conseil: '400, 600 ou 700 (var(--graisse-texte|note|forte))',
    test(ligne, sel) {
      if (barre(sel) || /@font-face/.test(sel)) return false;
      return /font-weight\s*:\s*(?:[1-35]00|[89]00)\b/.test(ligne)
        || /(?<![\w-])font\s*:\s*(?:italic\s+|normal\s+)?(?:[1-35]00|[89]00)\b/.test(ligne);
    },
  },
  {
    nom: 'ancien jeton',
    conseil: '--fs-mini|note|texte|titre|grand, --radius…',
    test: (ligne) => /var\(--(?:taille|arrondi)-/.test(ligne),
  },
  {
    // UN NOM PAR APPLI (07/12/2026, Charlie) : BAT Studio · Stock textile · Devis textile · Collections ·
    // Logo Maker · Cotes DTF · Pressage · Fast White · Chiffrage · Tarif Laser · Trotec Maker ·
    // Gabarit OLDA (« Gabarit pour Trotec » et « Gabarit pour Roland MO240 ») · Consommables · Planning · Dashboard.
    // Les anciens noms ne reviennent plus (« Gabarit Trotec » non plus, depuis le 07/12/2026).
    nom: 'ancien nom d\'appli',
    conseil: 'Trotec Maker, Gabarit OLDA, Fast White, Collections, Devis textile, Stock textile, Logo Maker, Tarif Laser (« Nom · OLDA » dans l\'onglet)',
    test: (ligne) => /Gabarits [Ll]aser|Gabarit Trotec|Planche OLDA|Planche DTF|Catalogue OLDA|Logo maker|Tarif laser|Devis rapide|OLDA · Devis textile|<title>Stock · OLDA/.test(ligne),
  },
  {
    nom: 'fenêtre native',
    conseil: 'oldaMessages.confirmer / toast / demander',
    test(ligne) {
      const l = ligne.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
      return /(?<![\w.$])(?:window\.)?(confirm|alert|prompt)\s*\(/.test(l)
        && !/function\s+(confirm|alert|prompt)\b/.test(l);
    },
  },

  // ------------------------------------------------------------ MONTAGNE
  {
    montagne: true,
    nom: 'couleur en dur',
    conseil: 'un jeton : var(--duck|ink|muted|line|surface|ok|warn|danger…), ou un jeton de l\'appli déclaré une fois',
    test(ligne, sel, f) {
      if (!style(f) || barre(sel) || declareJeton(ligne) || /@font-face|<meta|theme-color|<svg|<path|<rect|<circle|data:image/.test(ligne + sel)) return false;
      // rgba(var(--teinte), .12) : un jeton et sa transparence, pas une couleur en dur. Montagne V3 : la syntaxe
      // relative aussi, rgb(from var(--duck) r g b / .18) ou oklch(from var(--duck) calc(l + .2) c h) : calculée d'un jeton.
      const l = sansSecours(ligne).replace(/url\([^)]*\)/g, '')
        .replace(/\b(?:rgba?|hsla?|oklch|oklab)\(\s*from\s+var\(--[\w-]+\)(?:[^()]|\([^()]*\))*\)/g, 'var()')
        .replace(/\b(?:rgba?|hsla?)\(\s*var\(--[\w-]+\)\s*(?:,|\/)[^()]*\)/g, 'var()');
      if (!/(?:color|background|border|outline|fill|stroke|box-shadow|text-shadow|caret|accent)[\w-]*\s*:/i.test(l)) return false;
      return /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i.test(l);
    },
  },
  {
    montagne: true,
    nom: 'ombre en dur',
    conseil: 'var(--shadow|shadow-hover|shadow-pop|shadow-pouce|ring)',
    test(ligne, sel, f) {
      if (!style(f) || barre(sel) || declareJeton(ligne)) return false;
      const m = sansSecours(ligne).match(/box-shadow\s*:\s*([^;}'"`]+)/i);
      return !!m && /\d+px\s+-?\d/.test(m[1]);
    },
  },
  {
    montagne: true,
    nom: 'jeton partagé redéclaré',
    conseil: 'ce jeton vient d\'olda.css : le prendre tel quel, ou le changer dans le Dashboard',
    test: (ligne, sel, f) => style(f) && JETONS_PARTAGES.test(ligne),
  },
  {
    montagne: true,
    nom: 'texte coupé',
    conseil: 'jamais de « … » : overflow-wrap: anywhere, le nom passe à la ligne',
    test: (ligne, sel) => !barre(sel) && /text-overflow\s*:\s*ellipsis/.test(ligne),
  },
  {
    montagne: true,
    nom: 'mode sombre',
    conseil: 'Montagne n\'a pas de mode sombre',
    test: (ligne) => /prefers-color-scheme\s*:\s*dark/.test(ligne),
  },
  {
    montagne: true,
    nom: 'accordéon',
    conseil: 'jamais d\'accordéon dans l\'inspecteur : des étapes, ou le rare dans le menu « ⋯ » ; dans une fenêtre, des volets (boutons aria-expanded, voir charte.html), jamais <details>',
    test: (ligne) => /<details\b/.test(ligne),
  },
  {
    // LE bouton qui crée est le même partout (05/12/2026) : un bouton dont le texte commence par
    // « Nouveau / Nouvelle / Nouvel » (avec ou sans « + ») doit porter la classe olda-nouveau.
    montagne: true,
    nom: 'bouton « Nouveau » maison',
    conseil: 'class="olda-nouveau" (trait pointillé, en haut à gauche, identique partout), voir olda-composants.css',
    test(ligne, sel, f) {
      if (!/\.(html|js|mjs|jsx|tsx|ts)$/.test(f) || /olda-nouveau/.test(ligne)) return false;
      return /<button\b[^>]*>\s*(?:<[^>]+>\s*)*(?:\+\s*)?(?:Nouveau|Nouvelle|Nouvel)\b/i.test(ligne);
    },
  },
  {
    // MONTAGNE V2 (12/12/2026) : ces classes et ce jeton ont quitté olda-composants.css / olda.css.
    montagne: true,
    nom: 'classe retirée en V2',
    conseil: '.olda-coque / .olda-trois / .olda-cote à la place de .m-ecran / .m-col / .m-centre ; plus de toast (08/12)',
    test: (ligne) => /(?<![\w-])m-(?:ecran|col(?:--[gd]|__[a-z]+)?|centre|toast(?:--[a-z]+)?)(?![\w-])/.test(ligne),
  },
  {
    // MONTAGNE V2 (12/12/2026) : --muted, --faint et --danger ont changé (contraste) ; une copie en dur
    // de l'ancienne valeur ne suit plus la charte. Le secours d'un jeton, var(--muted, #…), reste permis.
    montagne: true,
    nom: 'ancienne teinte V1',
    conseil: 'var(--muted) au lieu de #5b6b78, var(--faint) au lieu de #7d8b96, var(--danger) au lieu de #d93025',
    test: (ligne, sel, f) => style(f) && !barre(sel) && !declareJeton(ligne) && /#(?:5b6b78|7d8b96|d93025)\b/i.test(sansSecours(ligne)),
  },
].filter((r) => MONTAGNE || !r.montagne);

let fautes = 0;
// L'AJOUT D'UNE RÉFÉRENCE PAR L'API (07/12/2026, Charlie : « cette charte doit s'appliquer à toutes les apps qui
// ajoutent une référence via l'API ») : une appli qui interroge l'API passe par oldaArticle (article.js du Dashboard).
const appelsApi = [];
let utiliseArticle = false;
// LE CLIC DROIT (Montagne V3, 12/12/2026, Charlie : « le clic droit partout ») : un menu clic droit passe par
// oldaSelection (selection.js du Dashboard : le même menu partout, au clavier, jamais d'action cachée là seulement).
// Un conseil, pas une faute : les applis qui ont encore leur menu maison passent au leur rythme.
const clicsMaison = [];
let utiliseSelection = false;
for (const racine of racines) {
  for (const f of fichiers(racine)) {
    const lignes = readFileSync(f, 'utf8').split('\n');
    if (lignes.slice(0, 30).some((l) => l.includes('charte-ok: fichier'))) continue;
    if (/\.(html|js|mjs|jsx|tsx|ts)$/.test(f)) {
      if (lignes.some((l) => l.includes('oldaArticle.'))) utiliseArticle = true;
      if (lignes.some((l) => l.includes('oldaSelection'))) utiliseSelection = true;
      lignes.forEach((l, i) => { if (/addEventListener\(\s*['"]contextmenu['"]|oncontextmenu\s*=/.test(l) && !l.includes('charte-ok')) clicsMaison.push(`${relative(process.cwd(), f)}:${i + 1}`); });
      lignes.forEach((l, i) => { if (/\/api\/(toptex\/product|catalogue\/reference)/.test(l) && !l.includes('charte-ok')) appelsApi.push(`${relative(process.cwd(), f)}:${i + 1}`); });
    }
    // LA COQUE (Montagne V2, 12/12/2026) : chaque page porte « montagne ». « olda-coque » (la grille à 3 zones)
    // n'est jamais exigée : une appli qui a sa propre mise en page la garde.
    if (MONTAGNE && f.endsWith('.html')) {
      const i = lignes.findIndex((l) => /<body\b/.test(l));
      if (i >= 0 && !lignes[i].includes('charte-ok')) {
        const classes = (lignes[i].match(/<body\b[^>]*\bclass="([^"]*)"/) || [, ''])[1].split(/\s+/);
        const manque = ['montagne'].filter((c) => !classes.includes(c));
        if (manque.length) {
          fautes++;
          console.log(`${relative(process.cwd(), f)}:${i + 1}  coque manquante → <body class="… montagne"> (la typographie Montagne)\n    ${lignes[i].trim().slice(0, 140)}`);
        }
      }
    }
    let sel = '';   // la dernière ligne qui ouvre une règle CSS : son sélecteur
    lignes.forEach((ligne, i) => {
      if (ligne.includes('{')) sel = ligne;
      if (ligne.includes('charte-ok') || ligne.length > 2000) return;
      for (const r of REGLES) {
        if (r.test(ligne, sel, f)) {
          fautes++;
          console.log(`${relative(process.cwd(), f)}:${i + 1}  ${r.nom} → ${r.conseil}\n    ${ligne.trim().slice(0, 140)}`);
        }
      }
    });
    // LA PLACE DES BOUTONS (05/12/2026) : « Nouveau … » seul dans l'en-tête de la colonne de gauche
    // (.olda-cote__tete) ; « Ajouter … » EN HAUT À GAUCHE (Charlie, 05/12/2026 : « l'ajout d'un article doit être
    // en haut à gauche »), en tête du corps de la colonne, au-dessus de la liste qu'il remplit — plus jamais au pied.
    if (MONTAGNE && /\.(html|js|mjs|jsx|tsx|ts)$/.test(f) && !lignes.slice(0, 30).some((l) => l.includes('charte-ok: fichier'))) {
      const texte = lignes.join('\n');
      for (const m of texte.matchAll(/<button\b[^>]*\bclass="[^"]*\bolda-(nouveau|ajouter)\b/g)) {
        const [, qui] = m;
        const ligne = texte.slice(0, m.index).split('\n').length;
        if (lignes[ligne - 1].includes('charte-ok')) continue;
        const dans = (parent) => new RegExp(`class="[^"]*\\b${parent}\\b[^"]*"[^>]*>\\s*$`).test(texte.slice(0, m.index));
        const ok = qui === 'nouveau' ? dans('olda-cote__tete') : !dans('olda-cote__pied');
        if (ok) continue;
        fautes++;
        const conseil = qui === 'nouveau'
          ? 'seul, premier enfant de class="olda-cote__tete" (colonne de gauche), le même x/y partout'
          : 'en haut de la colonne de gauche, en tête de class="olda-cote__corps" (sous son étape s\'il y en a une), au-dessus de la liste — jamais au pied';
        console.log(`${relative(process.cwd(), f)}:${ligne}  place du bouton « ${qui === 'nouveau' ? 'Nouveau' : 'Ajouter'} » → ${conseil} ; voir olda-composants.css\n    ${lignes[ligne - 1].trim().slice(0, 140)}`);
      }
    }
  }
}

if (MONTAGNE && appelsApi.length && !utiliseArticle) {
  fautes += appelsApi.length;
  for (const ou of appelsApi) console.log(`${ou}  référence cherchée par l'API sans oldaArticle → charger https://olda-dashboard.dockbear.workers.dev/article.js et passer par oldaArticle.champ (recherche, couleur en menu déroulant juste en dessous, repli hors API)`);
}

if (MONTAGNE && clicsMaison.length && !utiliseSelection) {
  for (const ou of clicsMaison) console.log(`${ou}  conseil (ne bloque pas) : menu clic droit maison → oldaSelection.clicDroit ou oldaSelection.liste (https://olda-dashboard.dockbear.workers.dev/selection.js), voir « Le clic droit » dans charte.html`);
}

const nom = MONTAGNE ? 'Charte Montagne' : 'Charte OLDA';
if (fautes) {
  console.log(`\n✗ ${nom} : ${fautes} écart(s). La charte : https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu`);
  process.exit(1);
}
console.log(`✓ ${nom} : tout est dans la charte${MONTAGNE ? ' (couleurs, ombres, jetons, textes entiers, sans mode sombre ni accordéon)' : ''}.`);
