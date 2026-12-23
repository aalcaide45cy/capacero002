import test from 'node:test';
import assert from 'node:assert/strict';
import { popupAllowed, popupDue, restPopup, stopPopup } from '../src/utils/newsletterPopup.js';

test('la ventana de la newsletter espera, descansa 30 días y no vuelve a quien se apuntó', () => {
  const box = {};
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  const day = 86400000, now = 1e12;
  assert.equal(popupAllowed(now), true);
  restPopup(now);
  assert.equal(popupAllowed(now + 29 * day), false); assert.equal(popupAllowed(now + 31 * day), true);
  stopPopup();
  assert.equal(popupAllowed(now + 999 * day), false);
  delete globalThis.localStorage;
  assert.equal(popupAllowed(now), false, 'sin almacenamiento no sale');
  assert.equal(popupDue(5, 1), false); assert.equal(popupDue(10, 0.6), true); assert.equal(popupDue(39, 0.2), false); assert.equal(popupDue(40, 0), true);
});
