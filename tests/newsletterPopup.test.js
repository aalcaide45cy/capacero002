import test from 'node:test';
import assert from 'node:assert/strict';
import { popupAllowed, stopPopup } from '../src/utils/newsletterPopup.js';

test('la ventana sale en cada visita y no vuelve a quien se apuntó', () => {
  const box = {};
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  assert.equal(popupAllowed(), true);
  box.capacero_newsletter_popup = String(Date.now() + 86400000); // descanso que dejaba la versión anterior
  assert.equal(popupAllowed(), true);
  stopPopup();
  assert.equal(popupAllowed(), false);
  delete globalThis.localStorage;
  assert.equal(popupAllowed(), false, 'sin almacenamiento no sale');
});
