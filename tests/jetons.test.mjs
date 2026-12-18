// Montagne V2 (12/12/2026) : le filet d'olda.css et d'olda-composants.css, servis à toutes les applis.
// Une valeur qui casse un contraste ou un jeton appelé sans être déclaré ne part plus en prod.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const jetons = readFileSync(new URL('../olda.css', import.meta.url), 'utf8');
const composants = readFileSync(new URL('../olda-composants.css', import.meta.url), 'utf8');

// Les déclarations d'un bloc (:root, ou l'habit de Mélina par-dessus :root).
const bloc = (debut) => {
  const i = jetons.indexOf(debut); assert.ok(i >= 0, debut);
  const corps = jetons.slice(jetons.indexOf('{', i) + 1, jetons.indexOf('\n}', i));
  return Object.fromEntries([...corps.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};
const racine = bloc(':root {');
const melina = { ...racine, ...bloc('html[data-habit="melina"] {') };

const lum = (hex) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
};
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const blanc = (v) => (v === '#fff' ? '#ffffff' : v);

for (const [habit, j] of [['par défaut', racine], ['Mélina', melina]]) {
  test(`contrastes AA (4,5:1) — habit ${habit}`, () => {
    const paires = [
      ['ink', 'page'], ['ink', 'surface'], ['muted', 'page'], ['muted', 'surface'], ['faint', 'page'], ['faint', 'surface'],
      ['sur-plein', 'duck'], ['sur-plein', 'danger'], ['sur-plein', 'ok'],
      ['ok', 'ok-bg'], ['warn', 'warn-bg'], ['danger', 'danger-bg'], ['danger', 'surface'],
    ];
    for (const [t, f] of paires) {
      const r = contraste(blanc(j[t]), blanc(j[f]));
      assert.ok(r >= 4.5, `--${t} sur --${f} : ${r.toFixed(2)}:1 (il faut 4,5)`);
    }
  });
}

test('les composants n\'appellent que des jetons déclarés', () => {
  const locaux = new Set(['taille', 'olda-i']);   // propres à un composant : posés par lui-même
  const declares = new Set(Object.keys(racine));
  const manquants = [...new Set([...composants.matchAll(/var\(--([\w-]+)/g)].map((m) => m[1]))]
    .filter((n) => !declares.has(n) && !locaux.has(n));
  assert.deepEqual(manquants, []);
});

test('cinq tailles de texte, pas une de plus', () => {
  const tailles = Object.keys(racine).filter((n) => n.startsWith('fs-'));
  assert.deepEqual(tailles.sort(), ['fs-grand', 'fs-mini', 'fs-note', 'fs-texte', 'fs-titre']);
});

test('l\'habit de Mélina ne recopie plus les jetons calculés', () => {
  const recopies = Object.keys(bloc('html[data-habit="melina"] {')).filter((n) => /^(?:hover|press|shadow|shadow-hover|ring|ring-doux|duck-voile|duck-hover|duck-press|element|glass|glass-strong|halo-\d)$/.test(n));
  assert.deepEqual(recopies, []);
});

// Montagne V3 (12/12/2026) : quatre arrondis qu'on distingue à l'œil, plus de verre ni de lueurs de couleur.
test('quatre arrondis, pas un de plus (pilule, 20, 12, 8)', () => {
  const valeurs = new Set(Object.entries(racine).filter(([n]) => n === 'pilule' || n.startsWith('radius')).map(([, v]) => v));
  assert.deepEqual([...valeurs].sort(), ['12px', '20px', '8px', '999px']);
});

test('les nuances se calculent depuis la teinte de base', () => {
  for (const n of ['duck-hover', 'duck-press', 'duck-voile', 'hover', 'press', 'element', 'element-hover', 'ring', 'ring-doux', 'voile', 'halo-1'])
    assert.match(racine[n], /from var\(--/, `--${n} doit se calculer (from var(--…)) : ${racine[n]}`);
  assert.equal(racine.glass, 'var(--surface)');
  for (const n of ['halo-1', 'halo-2', 'halo-3', 'halo-4']) assert.doesNotMatch(racine[n], /\d+,\s*\d+,\s*\d+/, `--${n} : plus de couleur en dur`);
});

// Montagne V3 (12/12/2026) : la lueur du fond est plus forte (deux teintes), donc un texte peut
// passer sur son cœur. --ink, --muted et --faint doivent tenir 4,5:1 sur la page teintée par chaque lueur.
const hexRgb = (h) => { const x = h.replace('#', ''); const f = x.length === 3 ? [...x].map((c) => c + c).join('') : x; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255); };
const versLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const versSrgb = (v) => Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
const enOklch = ([r, g, b]) => {
  [r, g, b] = [r, g, b].map(versLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
};
const depuisOklch = ([L, C, H]) => {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(versSrgb);
};
const versHex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
// rgb(from var(--x) r g b / a) ou oklch(from var(--x) calc(l + dl) calc(c + dc) calc(h - dh) / a) → [couleur, alpha]
const lueur = (j, v) => {
  let m = v.match(/^rgb\(from var\(--([\w-]+)\) r g b \/ ([.\d]+)\)$/);
  if (m) return [hexRgb(blanc(j[m[1]])), +m[2]];
  m = v.match(/^oklch\(from var\(--([\w-]+)\) calc\(l ([+-]) ([.\d]+)\) calc\(c ([+-]) ([.\d]+)\) calc\(h ([+-]) ([.\d]+)\) \/ ([.\d]+)\)$/);
  assert.ok(m, `lueur illisible pour le test : ${v}`);
  const [L, C, H] = enOklch(hexRgb(blanc(j[m[1]])));
  const sg = (s, x) => (s === '+' ? +x : -x);
  return [depuisOklch([L + sg(m[2], m[3]), C + sg(m[4], m[5]), H + sg(m[6], m[7])]), +m[8]];
};
for (const [habit, j] of [['par défaut', racine], ['Mélina', melina]]) {
  test(`les textes se lisent sur le cœur de chaque lueur — habit ${habit}`, () => {
    const page = hexRgb(j.page);
    for (const h of ['halo-1', 'halo-2', 'halo-3', 'halo-4']) {
      const [c, a] = lueur(j, j[h]);
      const fond = versHex(page.map((v, i) => v * (1 - a) + c[i] * a));
      for (const t of ['ink', 'muted', 'faint']) {
        const r = contraste(blanc(j[t]), fond);
        assert.ok(r >= 4.5, `--${t} sur la page sous --${h} (${fond}) : ${r.toFixed(2)}:1 (il faut 4,5)`);
      }
    }
  });
}

// LE FOND NE BOUGE PLUS (12/12/2026, Charlie : « mon dashboard est trop lourd et fait chauffer mon mac »).
// La dérive de la lueur (46 s, en boucle) obligeait la carte graphique à redessiner tout l'écran à chaque
// image, dans le Dashboard et dans chaque appli ouverte en cadre : le processus GPU de Chrome tournait à 90 %.
// Mesuré : 16-22 % de GPU lueur animée, 6 % lueur figée. Seul le squelette (le temps d'un chargement) boucle.
test('aucune animation en boucle dans les feuilles partagées, sauf le squelette de chargement', () => {
  const sansCommentaires = composants.replace(/\/\*[\s\S]*?\*\//g, '');
  const regles = [...sansCommentaires.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const enBoucle = regles.filter(([, , corps]) => /animation[^;]*\binfinite\b/.test(corps)).map(([, sel]) => sel.trim());
  assert.deepEqual(enBoucle, ['.olda-squelette']);
  assert.doesNotMatch(jetons, /animation[^;]*\binfinite\b/, 'olda.css ne pose aucune animation en boucle');
});

// LE LIEN DU CLIENT (18/12/2026, Charlie : « uniquement le lien ») : le bouton d'un BAT prêt copie le champ `copie`, rien autour.
test('bulle.js : « Copier le lien » ne copie que le lien du client', () => {
  const bulle = readFileSync(new URL('../bulle.js', import.meta.url), 'utf8');
  assert.match(bulle, /b\.textContent = 'Copier le lien'/);
  assert.match(bulle, /copierTexte\(m\.copie\)/);
  assert.match(bulle, /\.\.\.boutonLien\(m\)/);
});

// La bulle (bulle.js) tourne dans le Dashboard et dans chaque appli : un halo « du neuf » qui respirait sans fin sur un
// message non lu gardait la carte graphique au travail des heures. Seul le point rouge d'un enregistrement en cours boucle.
test('bulle.js : rien ne boucle sans fin, sauf le point d’enregistrement', () => {
  const bulle = readFileSync(new URL('../bulle.js', import.meta.url), 'utf8');
  const enBoucle = [...bulle.matchAll(/animation:[^;}]*\binfinite\b/g)].map((m) => m[0]);
  assert.deepEqual(enBoucle, ['animation:chatRec 1.1s ease-in-out infinite']);
  assert.doesNotMatch(bulle, /backdrop-filter/, 'plus de verre flouté (charte V3) : re-flouter à chaque image chauffe le Mac');
});
