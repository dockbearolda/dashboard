// Renommer ce qu'on télécharge (23/12/2026) : le nom commun d'un lot, et la fenêtre qui s'ouvre sur le nom
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../enregistrer.js', import.meta.url), 'utf8');
const communDe = new Function(`${js.match(/  function communDe[\s\S]*?\n  }\n/)[0]} return communDe;`)();

test('le nom commun s’arrête à un mot entier', () => {
  assert.equal(communDe(['GAB-19 Magnet - DECOUPE', 'GAB-19 Magnet - JAUNE']), 'GAB-19 Magnet');
  assert.equal(communDe(['Snack recto', 'Snack rouge']), 'Snack');
  assert.equal(communDe(['Logo', 'Logo noir']), 'Logo');
});
test('pas de nom commun : un seul fichier, ou rien de partagé', () => {
  assert.equal(communDe(['Devis']), '');
  assert.equal(communDe(['1 - DECOUPE', '1 - JAUNE']), '');
  assert.equal(communDe(['Recto', 'Verso']), '');
});
test('la fenêtre s’ouvre sur le nom, et ce qu’on y tape ne réveille pas les raccourcis de l’appli', () => {
  assert.match(js, /d\.showModal\(\); champs\[0\]\.zone\.focus\(\)/);
  assert.match(js, /\['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut'\]\) d\.addEventListener\(t, \(e\) => e\.stopPropagation\(\)\)/);
});
