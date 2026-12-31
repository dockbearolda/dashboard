// LA FENÊTRE COMMUNE (messages.js) ne se ferme, ni ne répond, sans un geste voulu (31/12/2026) : le deuxième clic d'un double-clic tombait
// sur le fond (fenêtre fermée aussitôt) ou sur « Supprimer » (supprimé sans avoir lu) ; un texte sélectionné puis lâché dehors perdait la saisie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page } from './faux-dom.mjs';

const rien = Symbol('ouverte');
function ouvrir(sorte, options) {
  const p = page(); p.charger('messages.js');
  let rendu = rien;
  p.window.oldaMessages[sorte](options).then((v) => { rendu = v; });
  const d = p.actif.closest('dialog');
  const bouton = (mot) => d.querySelectorAll('button').find((b) => b.textContent === mot);
  return { p, d, bouton, reponse: async () => { await new Promise((r) => setTimeout(r)); return rendu; } };
}
const SUPPRIMER = { titre: 'Supprimer « ACME » ?', texte: 'Elle disparaît du planning.', ok: 'Supprimer', danger: true };

test('le deuxième clic du double-clic qui l’a ouverte ne la ferme pas et ne répond pas à sa place', async () => {
  for (const cible of ['fond', 'Supprimer', 'Annuler']) {
    const f = ouvrir('confirmer', SUPPRIMER);
    f.p.heure += 120; f.p.clic(cible === 'fond' ? f.d : f.bouton(cible), 2);
    assert.equal(await f.reponse(), rien, cible);
    assert.equal(f.d.open, true, cible);
  }
});

test('un clic à côté la ferme, un bouton répond, même pressé très vite', async () => {
  const f = ouvrir('confirmer', SUPPRIMER); f.p.clic(f.d);
  assert.equal(await f.reponse(), false);
  const g = ouvrir('choisir', { titre: 'Livrer', choix: [{ label: 'En 2 fois', valeur: 2 }, { label: 'En 3 fois', valeur: 3 }] });
  g.p.clic(g.bouton('En 3 fois'));
  assert.equal(await g.reponse(), 3);
  // un double-clic donné plus tard, sur un bouton qu'on a eu le temps de lire
  const h = ouvrir('choisir', { titre: 'Livrer', choix: [{ label: 'En 2 fois', valeur: 2 }] });
  h.p.heure += 900; h.p.clic(h.bouton('En 2 fois'), 2);
  assert.equal(await h.reponse(), 2);
});

test('un texte sélectionné dans un champ puis lâché hors de la fenêtre ne la ferme pas', async () => {
  const f = ouvrir('demander', { titre: 'Enregistrer', champs: [{ nom: 'projet', label: 'Projet', valeur: 'Logo dos' }] });
  const champ = f.d.querySelector('input');
  f.p.clic(champ, 1, f.d);
  assert.equal(await f.reponse(), rien);
  assert.equal(f.d.open, true);
});
