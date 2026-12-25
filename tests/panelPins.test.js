// Chinchetas del panel: qué se puede fijar en Inicio y cómo se guarda la lista.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PINS, cleanPin, listPins, togglePin } from '../api/_lib/panel/pins.js';

test('solo se fijan pantallas y bloques del propio panel, con nombre', () => {
  assert.deepEqual(cleanPin({ href: '/admin/emails/stats#por-frase', label: '  Newsletter ·  Estadísticas · Por frase ' }), { href: '/admin/emails/stats#por-frase', label: 'Newsletter · Estadísticas · Por frase' });
  assert.deepEqual(cleanPin({ href: '/admin/videos', label: 'Vídeos' }), { href: '/admin/videos', label: 'Vídeos' });
  for (const href of ['https://otra.web/admin', '//otra.web', '/admin/../api', '/admin/videos?ver=x', 'javascript:alert(1)', '/estadisticas', '/admin/x#"><script>', '', null, 7])
    assert.equal(cleanPin({ href, label: 'x' }), null, String(href));
  assert.equal(cleanPin({ href: '/admin/videos', label: '   ' }), null);
  assert.equal(cleanPin({ href: '/admin/videos', label: 'a'.repeat(200) }).label.length, 80);
});

test('la lista guardada se lee sin repetidos ni restos, venga como lista o como texto', () => {
  const stored = [{ href: '/admin/videos', label: 'Vídeos' }, { href: '/admin/videos', label: 'Otra vez' }, { href: 'mal', label: 'x' }, null];
  assert.deepEqual(listPins(stored), [{ href: '/admin/videos', label: 'Vídeos' }]);
  assert.deepEqual(listPins(JSON.stringify(stored)), [{ href: '/admin/videos', label: 'Vídeos' }]);
  for (const bad of [null, undefined, 'no es json', { a: 1 }, 3]) assert.deepEqual(listPins(bad), []);
});

test('fijar añade al final sin repetir, quitar borra, y hay un tope', () => {
  const a = { href: '/admin/videos', label: 'Vídeos' }, b = { href: '/admin/emails#enviados', label: 'Newsletter · Envíos · Enviados y borradores' };
  assert.deepEqual(togglePin(null, a, true).pins, [a]);
  assert.deepEqual(togglePin([a], b, true).pins, [a, b]);
  assert.deepEqual(togglePin([a, b], { ...a, label: 'Vídeos (nuevo nombre)' }, true).pins, [b, { ...a, label: 'Vídeos (nuevo nombre)' }]);
  assert.deepEqual(togglePin([a, b], { href: a.href }, false).pins, [b]);
  assert.deepEqual(togglePin([a], { href: '/admin/no-fijado' }, false).pins, [a]);
  assert.match(togglePin([a], { href: 'https://otra.web', label: 'x' }, true).error, /no se puede fijar/);
  const full = Array.from({ length: MAX_PINS }, (_, i) => ({ href: `/admin/p${i}`, label: `P${i}` }));
  assert.match(togglePin(full, a, true).error, /Quita alguno/);
  assert.equal(togglePin(full, full[0], true).pins.length, MAX_PINS, 'volver a fijar una ya fijada no choca con el tope');
});
