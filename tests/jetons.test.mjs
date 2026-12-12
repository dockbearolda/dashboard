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
