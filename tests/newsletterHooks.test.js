import test from 'node:test';
import assert from 'node:assert/strict';
import { LINE_HOOKS } from '../src/utils/newsletterCopy.js';
import { nextHook } from '../src/utils/newsletterHooks.js';

test('hay 150 frases distintas, cortas y sin punto final', () => {
  assert.equal(LINE_HOOKS.length, 150);
  assert.equal(new Set(LINE_HOOKS.map((h) => h.toLowerCase())).size, 150);
  for (const h of LINE_HOOKS) { assert.ok(h.length <= 23, h); assert.doesNotMatch(h, /[.!]$/); }
});

test('no se repite ninguna frase hasta haberlas visto todas', () => {
  const box = {};
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  const first = LINE_HOOKS.map(() => nextHook());
  assert.equal(new Set(first).size, 150);
  const second = LINE_HOOKS.slice(1).map(() => nextHook());
  assert.equal(new Set([first.at(-1), ...second]).size, 150, 'la segunda vuelta tampoco repite');
  box.capacero_newsletter_frases = '{roto';
  assert.ok(LINE_HOOKS.includes(nextHook()));
  delete globalThis.localStorage;
  assert.ok(LINE_HOOKS.includes(nextHook()), 'sin almacenamiento también sale una');
});
