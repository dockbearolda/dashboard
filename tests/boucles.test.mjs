// 12/12/2026 : « --surface:var(--surface,#fff) » dans la fenêtre commune (messages.js) et la fenêtre Enregistrer
// (enregistrer.js). Un jeton qui se lit lui-même est une boucle : Chrome l'annule (le secours ne joue pas) et
// les fenêtres de toutes les applis devenaient transparentes. Aucun fichier servi ne doit en avoir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const racine = new URL('..', import.meta.url).pathname;
const ignores = new Set(['node_modules', 'tests', 'docs', '.git', '.claude', '.wrangler']);
function* fichiers(dir) {
  for (const n of readdirSync(dir)) {
    if (ignores.has(n)) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* fichiers(p);
    else if (/\.(css|html|js|mjs)$/.test(n)) yield p;
  }
}

test('aucun jeton ne se lit lui-même (--x: var(--x, …))', () => {
  const boucles = [];
  for (const f of fichiers(racine)) {
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      for (const m of l.matchAll(/(--[\w-]+)\s*:\s*var\(\s*\1\s*[,)]/g)) boucles.push(`${f.slice(racine.length)}:${i + 1} ${m[1]}`);
    });
  }
  assert.deepEqual(boucles, [], 'jetons en boucle (le fond devient transparent)');
});
