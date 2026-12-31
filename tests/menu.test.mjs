// LE MENU COMMUN (selection.js) ne disparaît ni ne revient tout seul (31/12/2026, Charlie : « je veux que le clic droit soit absolument parfait »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page } from './faux-dom.mjs';

function appli() {
  const p = page(); p.charger('selection.js');
  const carte = p.neuf('article', 'carte'), colonne = p.neuf('div', 'cartes', carte), voisine = p.neuf('div', 'cartes', p.neuf('article', 'carte')), centre = p.neuf('main', 'centre', colonne, voisine);
  const statut = p.neuf('button', 'statut'); carte.append(statut); carte.setAttribute('tabindex', '0');
  p.document.body.append(centre);
  const S = p.window.oldaSelection, faits = [];
  S.clicDroit(centre, { items: '.carte', actions: () => [{ label: 'Ouvrir', fn: () => faits.push('ouvrir') }] });
  statut.addEventListener('click', () => S.menu([{ label: 'Fait', fn: () => faits.push('fait') }], { source: statut }));
  return { p, S, carte, colonne, voisine, centre, statut, faits, droit: (n) => n.envoie('contextmenu', { button: 2, clientX: 20, clientY: 20 }) };
}
// Les lignes du menu à l'écran : le focus est sur la première, dans le Shadow DOM du menu.
const lignes = (a) => a.p.actif.closest('.menu').querySelectorAll('button');

test('un clic droit sur le menu lui-même n’ouvre pas celui de Chrome par-dessus', () => {
  const a = appli();
  assert.equal(a.droit(a.carte).defaultPrevented, true);
  const e = a.droit(lignes(a)[0]);
  assert.equal(e.defaultPrevented, true);
  assert.equal(a.S.ouvert(), true);
});

test('recliquer le bouton qui a ouvert le menu le referme ; un clic de plus le rouvre', () => {
  const a = appli();
  a.p.clic(a.statut); assert.equal(a.S.ouvert(), true);
  a.p.clic(a.statut); assert.equal(a.S.ouvert(), false);
  a.p.clic(a.statut); assert.equal(a.S.ouvert(), true);
});

test('fermé par un reclic, puis Entrée sur le bouton (sans la souris) : le menu s’ouvre', async () => {
  const a = appli();
  a.p.clic(a.statut); a.p.clic(a.statut);
  await new Promise((r) => setTimeout(r, 5));
  a.statut.envoie('click', { detail: 0 });
  assert.equal(a.S.ouvert(), true);
});

test('le menu du clic droit ouvert, un clic sur le bouton de la carte ouvre bien le sien', () => {
  const a = appli(); a.carte.removeAttribute('tabindex');   // le menu rend alors le focus au premier bouton de la carte : celui-là même
  a.droit(a.carte); assert.equal(a.S.ouvert(), true);
  a.p.clic(a.statut);
  assert.equal(a.S.ouvert(), true);
  a.p.clic(lignes(a)[0]);
  assert.deepEqual(a.faits, ['fait']);
});

test('l’élan d’un défilement déjà lancé ne ferme pas le menu qu’on vient d’ouvrir ; un nouveau défilement, si', () => {
  const a = appli();
  a.colonne.envoie('scroll'); a.p.heure += 16;
  a.droit(a.carte);
  for (let i = 0; i < 40; i++) { a.p.heure += 16; a.colonne.envoie('scroll'); }
  assert.equal(a.S.ouvert(), true, 'encore l’élan');
  a.p.heure += 400; a.colonne.envoie('scroll');
  assert.equal(a.S.ouvert(), false, 'un geste neuf');
});

test('une autre colonne qui défile ne ferme pas le menu ; la sienne, ou la page, si', () => {
  for (const [qui, reste] of [['voisine', true], ['colonne', false], ['centre', false], ['page', false]]) {
    const a = appli(); a.droit(a.carte); a.p.heure += 1000;
    (qui === 'page' ? a.p.document : a[qui]).envoie('scroll');
    assert.equal(a.S.ouvert(), reste, qui);
  }
});

test('l’élément visé n’est plus à l’écran : tout défilement ferme le menu', () => {
  const a = appli(); a.droit(a.carte); a.carte.remove(); a.p.heure += 1000;
  a.voisine.envoie('scroll');
  assert.equal(a.S.ouvert(), false);
});

test('une ligne choisie : le menu se ferme, l’appli est prévenue, puis le geste part', () => {
  const a = appli(); a.p.window.addEventListener('olda:menu-ferme', () => a.faits.push('fermé'));
  a.droit(a.carte); a.p.clic(lignes(a)[0]);
  assert.deepEqual(a.faits, ['fermé', 'ouvrir']);
  assert.equal(a.p.document.activeElement, a.carte, 'le focus revient à la carte');
});

test('chaque ligne du clic droit du planning a son icône, la même pour le même geste', () => {
  const p = page(); p.charger('selection.js');
  const icone = (label) => { p.window.oldaSelection.menu([{ label, fn() {} }], { x: 10, y: 10 }); return p.actif.closest('.menu').querySelector('.ic').innerHTML; };
  const mots = ['Ouvrir', 'Valider le BAT', 'Valider le test', 'Prendre les cotes', 'Reprendre les cotes', 'Ajouter un fichier', 'Voir le mockup', 'Envoyer le lien à Mélina', 'Renvoyer le lien à Mélina',
    'Lancer la livraison 2/3', 'Livrer en plusieurs fois', 'Ne plus livrer en plusieurs fois', 'Relancer un logo', 'Modifier les infos', 'Terminé', 'Mettre en reliquat', 'Annuler le reliquat', 'Archiver', 'Supprimer',
    'Supprimer les 3', 'Régler la zone', 'Replier', 'Déplier'];
  assert.deepEqual(mots.filter((m) => !icone(m)), []);
  assert.equal(icone('Prendre les cotes'), icone('Reprendre les cotes'));
  assert.equal(icone('Envoyer le lien à Mélina'), icone('Renvoyer le lien à Mélina'));
  assert.notEqual(icone('Prendre les cotes'), icone('Ouvrir'));
  assert.equal(icone('Acme Sàrl'), '');   // un nom n'a pas d'icône inventée
});
