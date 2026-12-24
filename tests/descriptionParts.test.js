import test from 'node:test';
import assert from 'node:assert/strict';
import { getDescriptionParts } from '../src/utils/descriptionParts.js';

const links = (text) => getDescriptionParts(text).filter((p) => p.type === 'link');
const chapters = (text) => getDescriptionParts(text).filter((p) => p.type === 'chapter');

test('enlaces: el de Bambu es de afiliado, la puntuación queda fuera y Patreon sigue como texto', () => {
  const bambu = 'https://eu.store.bambulab.com/referral/3dprinter?ref=NSTUMH1XCOSJ&skr=yes';
  const text = `Compra aquí: ${bambu}\n(mira https://www.youtube.com/watch?v=utIYIcUG0tM), y https://capacero3d.com.\nhttps://www.patreon.com/Capacero3d`;
  assert.deepEqual(links(text).map((l) => [l.url, l.isAffiliate, l.isInternal]), [
    [bambu, true, false],
    ['https://www.youtube.com/watch?v=utIYIcUG0tM', false, false],
    ['https://capacero3d.com', false, true]
  ]);
  assert.equal(links('https://es.wikipedia.org/wiki/A_(b)')[0].url, 'https://es.wikipedia.org/wiki/A_(b)');
  assert.equal(links('javascript:alert(1) www.sin-protocolo.com').length, 0);
});

test('capítulos: segundos correctos; una hora suelta no es un capítulo', () => {
  assert.deepEqual(chapters('00:00 Inicio\n01:23 - Medio\n1:02:03 Final').map((c) => c.seconds), [0, 83, 3723]);
  assert.equal(chapters('18:30 empieza el directo\nOtra línea').length, 0);
});

test('el texto no cambia', () => {
  const text = 'Hola\n\n  00:00 Uno  \n00:10 Dos\nver https://a.com/x, y fin\n';
  assert.equal(getDescriptionParts(text).map((p) => p.text).join(''), text);
  assert.deepEqual(getDescriptionParts(null), []);
});
