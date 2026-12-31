// LE PREMIER CLIC N'ATTEND PAS LE SON (31/12/2026) : le chat ouvrait la carte son au premier appui sur la page, et l'ouvrir fige Chrome
// 200 ms (mesuré) : le premier clic droit du planning attendait. On la réveille d'abord sans bloquer, on l'ouvre ensuite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../bulle.js', import.meta.url), 'utf8');
const bout = js.match(/ {2}let audio = null[\s\S]*?addEventListener\('keydown', debloquer[^\n]*\n/)[0];

function chat({ appareils = () => Promise.resolve([]) } = {}) {
  const faits = [], gestes = {};
  class AudioContext { constructor() { faits.push('ouvert'); this.state = 'suspended'; } resume() { faits.push('repris'); return Promise.resolve(); } }
  const lu = new Function('window', 'navigator', 'addEventListener', 'setTimeout', `${bout}; return () => audio;`)(
    { AudioContext }, { mediaDevices: { enumerateDevices: () => { faits.push('réveillé'); return appareils(); } } }, (t, fn) => { gestes[t] = fn; }, (fn) => { chat.apres = fn; });
  return { faits, gestes, audio: lu, suite: () => new Promise((ok) => setImmediate(ok)) };
}

test('au premier appui, rien de bloquant : la carte son se réveille, puis s’ouvre une seule fois', async () => {
  const c = chat();
  c.gestes.pointerdown(); c.gestes.pointerdown(); c.gestes.keydown();
  assert.deepEqual(c.faits, ['réveillé'], 'pendant les gestes');
  await c.suite();
  assert.deepEqual(c.faits, ['réveillé', 'ouvert', 'repris']);
  c.gestes.pointerdown();
  assert.deepEqual(c.faits.slice(3), ['repris'], 'encore suspendu (iPhone) : repris dans le geste suivant');
});

test('le réveil refusé, ou sans réponse : le son s’ouvre quand même', async () => {
  const refuse = chat({ appareils: () => Promise.reject(new Error('NotAllowedError')) });
  refuse.gestes.pointerdown(); await refuse.suite();
  assert.ok(refuse.audio());
  const muet = chat({ appareils: () => new Promise(() => {}) });
  muet.gestes.pointerdown(); await muet.suite();
  assert.equal(muet.audio(), null);
  chat.apres(); await muet.suite();
  assert.ok(muet.audio());
});
