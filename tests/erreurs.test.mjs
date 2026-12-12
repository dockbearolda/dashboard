// LA REMONTÉE DES ERREURS (12/12/2026) : POST/GET /api/erreurs du Worker, et erreurs.js côté appli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import worker from '../worker.js';

function kvFactice() {
  const m = new Map();
  return {
    m,
    async put(k, v, o) { m.set(k, { v, o }); },
    async get(k) { return m.has(k) ? m.get(k).v : null; },
    async list({ prefix }) {
      const keys = [...m.keys()].filter(k => k.startsWith(prefix)).sort().map(name => ({ name, metadata: m.get(name).o.metadata }));
      return { keys, list_complete: true };
    },
  };
}
const envoyer = (env, corps, origine = 'https://bat.myolda.com', hote = 'olda-dashboard.dockbear.workers.dev') =>
  worker.fetch(new Request('https://' + hote + '/api/erreurs', { method: 'POST', body: typeof corps === 'string' ? corps : JSON.stringify(corps), headers: { Origin: origine, 'Content-Type': 'text/plain' } }), env);
const lire = (env, hote, q = '') => worker.fetch(new Request('https://' + hote + '/api/erreurs' + q), env);
const UNE = { type: 'erreur', page: 'https://bat.myolda.com/', message: 'x is not defined', source: 'https://bat.myolda.com/app.js', ligne: 12, pile: 'ReferenceError…', poste: 'charlie' };

test('une erreur d’une appli OLDA est gardée 14 jours, avec son résumé', async () => {
  const env = { ERREURS: kvFactice() };
  const r = await envoyer(env, UNE);
  assert.equal(r.status, 204);
  const [[cle, { v, o }]] = [...env.ERREURS.m];
  assert.match(cle, /^e:\d{16}:[0-9a-f-]{8}$/);
  assert.equal(o.expirationTtl, 14 * 24 * 3600);
  assert.equal(o.metadata.m, 'x is not defined');
  assert.equal(o.metadata.po, 'charlie');
  assert.equal(JSON.parse(v).pile, 'ReferenceError…');
});

test('un autre site est refusé, rien n’est gardé', async () => {
  const env = { ERREURS: kvFactice() };
  for (const o of ['https://exemple.com', 'https://myolda.com.exemple.com', '']) assert.equal((await envoyer(env, UNE, o)).status, 403);
  assert.equal(env.ERREURS.m.size, 0);
});

test('trop gros, illisible ou sans message : refusé', async () => {
  const env = { ERREURS: kvFactice() };
  assert.equal((await envoyer(env, { ...UNE, pile: 'a'.repeat(7000) }, 'https://logo.myolda.com')).status, 413);
  assert.equal((await envoyer(env, '{pas du json', 'https://logo.myolda.com')).status, 400);
  assert.equal((await envoyer(env, { ...UNE, message: '' }, 'https://logo.myolda.com')).status, 400);
  assert.equal(env.ERREURS.m.size, 0);
});

test('le résumé tient dans les 1 024 octets des métadonnées, même tout en accents', async () => {
  const env = { ERREURS: kvFactice() };
  await envoyer(env, { ...UNE, message: 'é'.repeat(300), source: 'è'.repeat(160), page: 'à'.repeat(120) }, 'https://nuancier.myolda.com');
  const [{ o }] = [...env.ERREURS.m.values()];
  assert.ok(new TextEncoder().encode(JSON.stringify(o.metadata)).length <= 1024);
  assert.ok(o.metadata.m.length > 0);
});

test('30 par minute et par adresse, pas plus', async () => {
  const env = { ERREURS: kvFactice() };
  const s = [];
  for (let i = 0; i < 32; i++) s.push((await envoyer(env, { ...UNE, ligne: i }, 'https://pressage.myolda.com')).status);
  assert.equal(s.filter(x => x === 204).length, 30);
  assert.equal(s.at(-1), 429);
});

test('la liste se lit seulement derrière Cloudflare Access (olda.myolda.com)', async () => {
  const env = { ERREURS: kvFactice() };
  await envoyer(env, UNE, 'https://planning.myolda.com');
  assert.equal((await lire(env, 'olda-dashboard.dockbear.workers.dev')).status, 404);
  const r = await lire(env, 'olda.myolda.com');
  assert.equal(r.status, 200);
  const l = await r.json();
  assert.equal(l.length, 1);
  assert.equal(l[0].m, 'x is not defined');
  const une = await lire(env, 'olda.myolda.com', '?cle=' + encodeURIComponent(l[0].cle));
  assert.equal((await une.json()).o, 'https://planning.myolda.com');
  assert.equal((await lire(env, 'olda.myolda.com', '?cle=../autre')).status, 404);
});

// erreurs.js, dans une page factice.
function page({ tampon = [] } = {}) {
  const ecoute = {}, envois = [];
  const fen = {
    location: { origin: 'https://bat.myolda.com', pathname: '/' },
    document: { title: 'BAT Studio', currentScript: { src: 'https://olda-dashboard.dockbear.workers.dev/erreurs.js' } },
    navigator: { userAgent: 'Chrome', sendBeacon: (u, b) => { envois.push({ u, b }); return true; } },
    localStorage: { getItem: () => 'loic' },
    addEventListener: (t, f) => { (ecoute[t] ||= []).push(f); },
    Blob: class { constructor(p) { this.texte = p.join(''); } },
    URL,
  };
  if (tampon.length) fen.__oldaErreursLacher = () => tampon;
  fen.window = fen;
  vm.runInNewContext(fs.readFileSync(new URL('../erreurs.js', import.meta.url), 'utf8'), fen);
  const lancer = (t, e) => (ecoute[t] || []).forEach(f => f({ type: t, ...e }));
  return { fen, envois, lancer, corps: i => JSON.parse(envois[i].b.texte) };
}

test('erreurs.js : envoie au Dashboard, la même erreur une fois, cinq au plus', () => {
  const p = page();
  assert.equal(typeof p.fen.oldaErreurs.signaler, 'function');
  p.lancer('error', { message: 'Uncaught TypeError: a is null', filename: 'https://bat.myolda.com/x.js', lineno: 3 });
  p.lancer('error', { message: 'Uncaught TypeError: a is null', filename: 'https://bat.myolda.com/x.js', lineno: 3 });
  assert.equal(p.envois.length, 1);
  assert.equal(p.envois[0].u, 'https://olda-dashboard.dockbear.workers.dev/api/erreurs');
  assert.equal(p.corps(0).poste, 'loic');
  assert.equal(p.corps(0).ligne, 3);
  for (let i = 0; i < 10; i++) p.lancer('error', { message: 'autre ' + i });
  assert.equal(p.envois.length, 5);
});

test('erreurs.js : ni le bruit, ni les extensions, ni les requêtes annulées', () => {
  const p = page();
  p.lancer('error', { message: 'Script error.' });
  p.lancer('error', { message: 'ResizeObserver loop completed with undelivered notifications.' });
  p.lancer('error', { message: 'boum', filename: 'chrome-extension://abc/x.js' });
  p.lancer('unhandledrejection', { reason: { name: 'AbortError', message: 'aborted' } });
  assert.equal(p.envois.length, 0);
  p.lancer('unhandledrejection', { reason: new Error('réseau') });
  assert.equal(p.corps(0).type, 'promesse');
});

test('erreurs.js : reprend celles que barre.js a retenues avant lui', () => {
  const p = page({ tampon: [{ type: 'error', message: 'au démarrage', lineno: 1 }] });
  assert.equal(p.envois.length, 1);
  assert.equal(p.corps(0).message, 'au démarrage');
});
