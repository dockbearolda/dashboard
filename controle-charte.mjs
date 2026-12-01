#!/usr/bin/env node
// ===========================================================================
// OLDA — LE CONTRÔLE DE LA CHARTE (01/12/2026)
// ---------------------------------------------------------------------------
// Empêche une appli de revenir en arrière une fois uniformisée :
//   1. une taille de texte en px écrite en dur (font-size: 13px, font: 600 15px …)
//      → on prend un des 5 jetons : var(--fs-mini|note|texte|titre|grand) ;
//   2. une fenêtre native du navigateur : confirm(), alert(), prompt()
//      → oldaMessages.confirmer / toast / demander (messages.js).
//
// La source est ICI (dépôt du Dashboard). Chaque appli en garde une copie
// dans scripts/controle-charte.mjs, lancée par « npm test » :
//     node scripts/controle-charte.mjs            (le dossier courant)
//     node scripts/controle-charte.mjs src index.html (des dossiers / fichiers précis)
//
// Exception voulue (document imprimé, dessin sur canvas, PDF…) : écrire
// « charte-ok » en commentaire sur la même ligne, avec la raison. Un fichier
// entier hors interface (la feuille BAT imprimée) : « charte-ok: fichier » dans
// ses 30 premières lignes, avec la raison.
// Ne touche ni au JS qui dessine (ctx.font = …) ni aux unités pt / mm.
// ===========================================================================

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

// Hors contrôle : les builds, les tests, la doc, et le code serveur (e-mails en
// px obligatoires : les messageries ne lisent pas les variables CSS).
const IGNORES = new Set(['node_modules', '.git', 'dist', 'dist-cf', 'build', '.wrangler', '.claude', 'coverage',
  'test', 'tests', '__tests__', 'scripts', 'fonts', 'vendor', 'docs', 'prototypes', 'server', 'worker', 'mail']);
const FICHIERS_SERVEUR = /^(server|worker)\.m?js$|\.test\.|^controle-charte\.mjs$/;
const EXTS = new Set(['.html', '.css', '.js', '.mjs', '.ts', '.tsx', '.jsx']);

const racines = process.argv.slice(2);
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

// Retire les var(--x, 16px) : le px de secours d'un jeton n'est pas « en dur ».
const sansSecours = (l) => l.replace(/var\(\s*--[\w-]+\s*,[^()]*\)/g, 'var()');

const REGLES = [
  {
    nom: 'taille en dur',
    conseil: 'var(--fs-mini|note|texte|titre|grand)',
    test(ligne) {
      const l = sansSecours(ligne);
      if (/\bctx\.font\b|\.font\s*=|fillText|measureText/.test(l)) return false;   // dessin sur canvas
      return /font-size\s*:\s*-?\d*\.?\d+px/i.test(l)
        || /(?<![\w-])font\s*:[^;{}'"`]*?(?<![\w/.])\d+(?:\.\d+)?px/i.test(l)   // pas l'interligne « /20px »
        || /fontSize\s*[:=]\s*['"`]?\d*\.?\d+(px)?['"`]?\s*[,}]/.test(l);
    },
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
];

let fautes = 0;
for (const racine of racines) {
  for (const f of fichiers(racine)) {
    const lignes = readFileSync(f, 'utf8').split('\n');
    if (lignes.slice(0, 30).some((l) => l.includes('charte-ok: fichier'))) continue;
    lignes.forEach((ligne, i) => {
      if (ligne.includes('charte-ok') || ligne.length > 2000) return;
      for (const r of REGLES) {
        if (r.test(ligne)) {
          fautes++;
          console.log(`${relative(process.cwd(), f)}:${i + 1}  ${r.nom} → ${r.conseil}\n    ${ligne.trim().slice(0, 140)}`);
        }
      }
    });
  }
}

if (fautes) {
  console.log(`\n✗ Charte OLDA : ${fautes} écart(s). Voir https://olda.myolda.com/charte.html`);
  process.exit(1);
}
console.log('✓ Charte OLDA : aucune taille en dur, aucune fenêtre native.');
