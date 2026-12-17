// BASE CLIENTS & PROJETS (17/12/2026) : la logique de clients/logique.js — chercher partout, restreindre à une liste,
// l'ordre des flèches, ce que le poste garde pour s'ouvrir tout de suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const fen = {};
fen.window = fen;
vm.runInNewContext(fs.readFileSync(new URL('../clients/logique.js', import.meta.url), 'utf8'), fen);
const L = fen.oldaBaseLogique;

// Une petite base : deux Pro, un One Shot, un à classer.
const client = (id, nom, cat) => ({ id, nom, cat, mots_: L.plat(nom) });
const projet = (c, ref, titre, maj, secteur = 'dtf') => ({ c, source: 'bat', ref, titre, maj, secteur, mots_: L.plat(titre) });
const CLIENTS = [client('a', 'Blue Martini', 'pro'), client('b', 'Café du Port', 'pro'), client('c', 'Le Carpaccio', 'oneshot'), client('d', 'Zoé', undefined)];
const PAR_ID = new Map(CLIENTS.map((c) => [c.id, c]));
const PROJETS = [
  projet('a', '1', 'polos staff', '2026-12-10'), projet('a', '2', 'casquettes', '2026-12-15', 'trotec'),
  projet('b', '3', 'tabliers', '2026-12-01'), projet('c', '4', 'polos serveurs', '2026-12-16'), projet('d', '5', 'sweat', '2026-11-30'),
];
// Array.from : les tableaux nés dans le contexte de logique.js ne sont pas ceux d'ici (deepEqual strict compare le prototype).
const refs = (l) => Array.from(l, (e) => e.ref).sort();
const ids = (l) => Array.from(l, (c) => c.id);
const f = (o = {}) => ({ q: '', cat: 'pro', limite: false, client: '', secteur: '', ...o });

test('sans recherche : seulement la liste choisie', () => {
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f())), ['1', '2', '3']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ cat: 'oneshot' }))), ['4']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ cat: '' }))), ['5']);   // à classer : sans catégorie
});

test('la recherche cherche partout : un One Shot se trouve depuis la liste Pro', () => {
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ q: 'carpaccio' }))), ['4']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ q: 'polos' }))), ['1', '4']);
  // les mots se cherchent dans le projet OU son client, accents et casse ignorés
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ q: 'CAFE tablier' }))), ['3']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ q: 'zoe' }))), ['5']);
});

test('restreinte à une liste, la recherche ne cherche plus que là', () => {
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ q: 'polos', limite: true }))), ['1']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ q: 'polos', limite: true, cat: 'oneshot' }))), ['4']);
});

test('le client et le secteur filtrent, et se laissent ignorer pour compter', () => {
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ client: 'a' }))), ['1', '2']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ secteur: 'trotec' }))), ['2']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ client: 'a', secteur: 'trotec' }), { secteur: true })), ['1', '2']);
  assert.deepEqual(refs(L.projets(PROJETS, PAR_ID, f({ client: 'a' }), { client: true, cat: true })), ['1', '2', '3', '4', '5']);
});

test('les clients d’une liste qui répondent : par un projet ou par leur nom', () => {
  const vis = (cat, o) => ids(L.clientsVisibles(cat, CLIENTS, PROJETS, PAR_ID, f(o)));
  assert.deepEqual(vis('pro'), ['a', 'b']);
  assert.deepEqual(vis('oneshot', { q: 'polos' }), ['c']);          // trouvé depuis la liste Pro
  assert.deepEqual(vis('pro', { q: 'polos' }), ['a']);
  assert.deepEqual(vis('pro', { q: 'port' }), ['b']);               // par son nom
  assert.deepEqual(vis('pro', { secteur: 'trotec' }), ['a']);       // un secteur imposé : seulement ceux qui en ont
  assert.deepEqual(vis('', { q: 'zoe' }), ['d']);
  assert.deepEqual(vis('pro', { q: 'personne' }), []);
});

test('l’ordre du centre : groupé par client dans l’ordre de gauche, le plus récent d’abord', () => {
  const az = (x, y) => PAR_ID.get(x).nom.localeCompare(PAR_ID.get(y).nom, 'fr');
  assert.deepEqual(Array.from(L.ordreProjets(PROJETS, { ordreClients: az }), (e) => e.ref), ['2', '1', '3', '4', '5']);
  assert.deepEqual(Array.from(L.ordreProjets(PROJETS.filter((e) => e.c === 'a'), { client: 'a' }), (e) => e.ref), ['2', '1']);
});

test('les flèches : le suivant, le précédent, une butée aux bouts', () => {
  const cles = ['x', 'y', 'z'];
  assert.equal(L.voisin(cles, null, 1), 'x');
  assert.equal(L.voisin(cles, null, -1), 'z');
  assert.equal(L.voisin(cles, 'x', 1), 'y');
  assert.equal(L.voisin(cles, 'z', 1), 'z');
  assert.equal(L.voisin(cles, 'x', -1), 'x');
  assert.equal(L.voisin(cles, 'perdu', 1), 'x');
  assert.equal(L.voisin([], 'x', 1), null);
});

function stockFactice(plein = false) {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (plein) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
  };
}

test('l’index gardé sur le poste : relu tel quel, sans l’annuaire ; illisible ou plein = rien', () => {
  const s = stockFactice();
  assert.equal(L.lireCache(s), null);
  assert.equal(L.garderCache(s, { version: 'v1', clients: [{ id: 'a' }], elements: [], annuaire: [{ nom: 'x' }] }), true);
  assert.deepEqual(JSON.parse(JSON.stringify(L.lireCache(s))), { version: 'v1', clients: [{ id: 'a' }], elements: [] });
  s.setItem('bc_index_v2', '{pas du json');
  assert.equal(L.lireCache(s), null);
  s.setItem('bc_index_v2', JSON.stringify({ version: '', clients: [], elements: [] }));
  assert.equal(L.lireCache(s), null);
  assert.equal(L.garderCache(stockFactice(true), { version: 'v1', clients: [], elements: [] }), false);
});

test('les dossiers gardés : seulement les bons, les plus récents d’abord', () => {
  const s = stockFactice();
  const m = new Map([
    ['vieux', { d: { bat: { url: '/a.pdf' } }, le: 1 }],
    ['neuf', { d: { bat: { url: '/b.pdf' } }, le: 3 }],
    ['encours', { d: { charge: true }, le: 4 }],
    ['rate', { d: { erreur: true }, le: 5 }],
  ]);
  assert.equal(L.garderDossiers(s, m), true);
  const relu = L.lireDossiers(s);
  assert.deepEqual([...relu.keys()], ['neuf', 'vieux']);
  assert.equal(relu.get('neuf').d.bat.url, '/b.pdf');
  s.setItem('bc_dossiers_v1', 'cassé');
  assert.equal(L.lireDossiers(s).size, 0);
});

test('le PDF dans le lecteur de Chrome : petit sans barre, grand avec', () => {
  assert.equal(L.apercu('/olda-bat/api/data/bat/x/BAT.pdf'), '/olda-bat/api/data/bat/x/BAT.pdf#toolbar=0&navpanes=0&view=Fit');
  assert.equal(L.apercu('/base/fichiers/abc#page=2', true), '/base/fichiers/abc#view=Fit');
});
