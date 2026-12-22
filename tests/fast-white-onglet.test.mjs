// FAST WHITE S'OUVRE COMME LES AUTRES APPLIS (22/12/2026, Charlie : « quand je l'ouvre ça m'ouvre une nouvelle page […] ça s'ouvre
// pas comme les autres APP »). « Imprimer le test dans Fast White » (la discussion) est sur la page du Dashboard elle-même, que
// barre.js ne suit pas : un onglet du navigateur de plus à chaque test. Il passe par ouvrir(), comme les cartes et la recherche.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../bulle.js', import.meta.url), 'utf8');
const i = src.indexOf('function boutonPlanche(');
const code = src.slice(i, src.indexOf('\n  }\n', i) + 4);
const bouton = (window) => new Function('window', 'el', `${code}; return boutonPlanche({ planche: 'bat-p42-essai', pour: 'charlie' }, false)[0];`)(window, () => ({}));
const FW = 'http://127.0.0.1:47831/bat?id=bat-p42-essai&zone=test&auto=1';
const clic = (a, touches = {}) => { let arrete = false; a.onclick?.({ button: 0, ...touches, preventDefault() { arrete = true; } }); return arrete; };

test('sur le Dashboard : l’onglet Fast White du Dashboard', () => {
  const ouverts = [], a = bouton({ oldaOuvrir: (u) => ouverts.push(u) });
  assert.equal(a.href, FW);
  assert.equal(clic(a), true, 'le lien ne fait plus son onglet du navigateur');
  assert.deepEqual(ouverts, [FW]);
});

test('avec ⌘ ou Ctrl, ou hors du Dashboard : le lien ordinaire', () => {
  const ouverts = [], a = bouton({ oldaOuvrir: (u) => ouverts.push(u) });
  assert.equal(clic(a, { metaKey: true }) || clic(a, { ctrlKey: true }) || clic(a, { shiftKey: true }), false);
  assert.deepEqual(ouverts, []);
  const seul = bouton({});
  assert.equal(clic(seul), false);
  assert.equal(seul.target, '_blank');
});
