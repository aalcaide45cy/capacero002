import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.ADMIN_ENC_KEY ||= crypto.randomBytes(32).toString('base64');
const { bodyToHtml, bodyToText, campaignEmail, cleanEmail, clickUrl, fillName, firstName, oneLine, readTrack, readUnsubToken, unsubToken } = await import('../api/_lib/newsletter/core.js');

const { fillVideo, isSponsored, videoFields } = await import('../api/_lib/newsletter/videoText.js');
const { parseContacts } = await import('../api/_lib/newsletter/importContacts.js');

test('cleanEmail acepta direcciones normales y rechaza inyecciones', () => {
  assert.equal(cleanEmail('  Ana.Perez+3d@Example.COM '), 'ana.perez+3d@example.com');
  for (const bad of ['', 'ana', 'ana@x', 'a b@x.es', 'a@x.es,b@x.es', 'a@x.es\nBcc: b@x.es', '<a@x.es>', `${'a'.repeat(200)}@x.es`]) assert.equal(cleanEmail(bad), null, bad);
});
test('el enlace de baja solo vale con su firma', () => {
  const t = unsubToken(42);
  assert.equal(readUnsubToken(t), '42');
  assert.equal(readUnsubToken(t.replace('42.', '43.')), null);
  assert.equal(readUnsubToken('42'), null);
  assert.equal(readUnsubToken(undefined), null);
});
test('el texto se convierte en HTML sin dejar pasar etiquetas ni enlaces peligrosos', () => {
  const html = bodyToHtml('## Hola\n\nUn **truco** & <script>x</script>\nsegunda\n\n- uno\n- [dos](https://a.es/?a=1&b=2)\n\n[mal](javascript:alert(1)) [web](/video/x)');
  assert.match(html, /<h2[^>]*>Hola<\/h2>/);
  assert.match(html, /<strong>truco<\/strong> &amp; &lt;script&gt;/);
  assert.match(html, /<br>segunda/);
  assert.match(html, /<li[^>]*>uno<\/li>/);
  assert.match(html, /href="https:\/\/a\.es\/\?a=1&amp;b=2"/);
  assert.match(html, /href="https:\/\/capacero3d\.aalcaide45cy\.workers\.dev\/video\/x"/);
  assert.doesNotMatch(html, /href="javascript/);
  assert.equal(bodyToText('**a** [b](https://c.es)'), 'a b (https://c.es)');
});
test('cada email lleva enlace de baja y el vídeo elegido', () => {
  const m = campaignEmail({ subject: 'S', preheader: 'P', body: 'Hola' }, { title: 'A <b>', slug: 'a-b', youtube_id: 'abcdefghijk' }, 'https://x.es/baja?t=1');
  for (const part of [m.html, m.text]) { assert.match(part, /https:\/\/x\.es\/baja\?t=1/); assert.match(part, /watch\?v=abcdefghijk/); }
  assert.match(m.html, /A &lt;b&gt;/);
  assert.equal(oneLine('a\r\nBcc: b', 50), 'a Bcc: b');
});
test('nombre, posición del vídeo y medición', () => {
  assert.equal(firstName('  jOSÉ luis '), 'José');
  assert.equal(firstName('<b>'), '');
  assert.equal(fillName('Hola, {nombre}:', null), 'Hola:');
  assert.equal(fillName('Hola, {nombre}:', 'ANA'), 'Hola, Ana:');
  const v = { title: 'T', youtube_id: 'abcdefghijk', sponsored: true };
  const m = campaignEmail({ subject: '{nombre}, mira', preheader: '', body: 'Antes\n\n{video}\n\nDespués [x](https://a.es/?a=1&b=2)\n\n[[Ir]](https://b.es)' }, v, 'https://x.es/baja?t=1', { name: 'ana', delivery: 7 });
  assert.equal(m.subject, 'Ana, mira');
  assert.ok(m.html.indexOf('Antes') < m.html.indexOf('hqdefault') && m.html.indexOf('hqdefault') < m.html.indexOf('Después'));
  assert.match(m.html, /Publicidad/); assert.match(m.text, /Publicidad/);
  assert.doesNotMatch(m.html, /href="https:\/\/(a|b)\.es/);
  assert.match(m.html, /newsletter\/a\?d=7\./);
  assert.match(m.html, /href="https:\/\/x\.es\/baja\?t=1"/, 'la baja va directa, sin medir');
  const u = new URL(clickUrl(7, 'https://a.es/?a=1&b=2'));
  assert.equal(readTrack(u.searchParams.get('d'), u.searchParams.get('u')), '7');
  assert.equal(readTrack(u.searchParams.get('d'), 'https://malo.es'), null);
});
test('los datos del vídeo salen de su descripción, y lo que falta se quita', () => {
  const f = videoFields({ title: 'Cómo medir piezas #3', description: 'Cómo medir piezas. Descubre cómo evitar sorpresas cuando imprimes en casa.\n\n💡 Lo que aprenderás\n• Poner a cero\n• Medir por dentro\n\nSuscríbete a @x\nhttps://y.es' });
  assert.equal(f.resumen, 'Descubre cómo evitar sorpresas cuando imprimes en casa.');
  assert.equal(f.puntos, '- Poner a cero\n- Medir por dentro');
  const caps = videoFields({ title: 'X', description: '00:00 Introducción\n00:40 El problema real\n02:00 La solución\n03:00 Conclusión' });
  assert.equal(caps.puntos, '- El problema real\n- La solución');
  assert.equal(fillVideo('Hola, {nombre}:\n\n{resumen}\n\nEsto verás:\n\n{puntos}\n\nAdiós', { titulo: 'T', resumen: '', puntos: '' }), 'Hola, {nombre}:\n\nAdiós');
  assert.ok(isSponsored('Este vídeo incluye una colaboración remunerada con X'));
  assert.ok(!isSponsored('Vídeo normal'));
});
test('todos los emails terminan con la despedida, una sola vez', () => {
  const end = (body, o) => campaignEmail({ subject: 'S', preheader: '', body }, { title: 'V', youtube_id: 'abcdefghijk' }, 'https://x.es/baja', o);
  for (const body of ['Hola', 'Hola\n\n{video}\n\nPD: adiós', 'Hola\n\n¡Que tengas un buen dia! 👍', 'Hola\n\nQue tengas un buen día 😊👍\n\nPD: adiós']) for (const members of [true, false]) {
    const m = end(body, { members });
    for (const part of [m.html, m.text]) assert.equal(part.match(/que tengas/gi).length, 1, body);
    assert.match(m.html, /Que tengas un buen día 😊👍<\/p><\/td>/); assert.match(m.text, /\n\nQue tengas un buen día 😊👍\n\n--\n/);
  }
  assert.match(end('Que tengas un buen día de impresión').text, /buen día de impresión[^]*Que tengas un buen día 😊👍/);
  assert.doesNotMatch(end('Hola', { farewell: false }).html, /Que tengas/);
});
test('importar contactos pegados desde Excel', () => {
  const tab = 'Fecha\tNombre\tApellidos\tEmail\tPaís\n1/1\tana maría\tP\tAna@x.es\tEspaña\n1/1\tLuis\tQ\tluis@gmail.con\tEspaña\n1/1\tAna\tP\tana@x.es\tEspaña';
  assert.deepEqual(parseContacts(tab, { cleanEmail, firstName }), { contacts: [{ email: 'ana@x.es', name: 'Ana', country: 'España' }], bad: ['luis@gmail.con'] });
  assert.deepEqual(parseContacts('2026-03-25\tPepe\tpepe@x.es', { cleanEmail, firstName }).contacts, [{ email: 'pepe@x.es', name: 'Pepe', country: null }]);
});

test('ilustración arriba y recuadro de miembros solo cuando el email no trata ya de eso', () => {
  const c = { subject: 'S', preheader: '', body: 'Hola', image: '/email/x.jpg' };
  const m = campaignEmail(c, null, 'https://x.es/baja', { members: true });
  assert.match(m.html, /<img src="https:\/\/capacero3d\.aalcaide45cy\.workers\.dev\/email\/x\.jpg"/);
  assert.match(m.html, />Hazte miembro</); assert.match(m.text, /Hazte miembro: https.+\/join\b/);
  assert.match(m.html, /\/channel\/[^"]+\/join"[^>]*>Hazte miembro</, 'el botón abre las suscripciones, no un vídeo');
  const own = campaignEmail({ ...c, image: null, body: '[[Ver]](https://www.youtube.com/watch?v=skuAHe8m0oQ)' }, null, 'https://x.es/baja', { members: true });
  assert.doesNotMatch(own.html, />Hazte miembro</); assert.doesNotMatch(own.html, /\/email\//);
  assert.doesNotMatch(campaignEmail(c, null, 'https://x.es/baja').html, />Hazte miembro</);
});

test('bloques del editor: imagen, línea y recuadro de miembros donde se ponga', async () => {
  const { MAIL_BASE } = await import('../api/_lib/newsletter/core.js');
  const html = bodyToHtml('Uno\n\n![Una "foto"](/email/x.jpg)\n\n---\n\n![fuera](https://a.es/f.png)\n\n![mal](javascript:alert(1))\n\n{miembros}');
  assert.match(html, new RegExp(`<img src="${MAIL_BASE}/email/x\\.jpg" width="548" alt="Una &quot;foto&quot;"`));
  assert.match(html, /<hr style=/); assert.match(html, /src="https:\/\/a\.es\/f\.png"/);
  assert.doesNotMatch(html, /javascript:[^<]*"/, 'una dirección que no es https se queda en texto');
  assert.doesNotMatch(html, /\{miembros\}/, 'sin recuadro que poner, la marca no deja nada');
  assert.equal(bodyToText('Uno\n\n![foto](/email/x.jpg)\n\n---\n\nDos'), 'Uno\n\nDos');

  const c = { subject: 'S', preheader: '', body: 'Antes\n\n{miembros}\n\nDespués' };
  const m = campaignEmail(c, null, 'https://x.es/baja');
  assert.equal(m.html.match(/>Hazte miembro</g).length, 1, 'el recuadro sale aunque el email sea manual');
  assert.ok(m.html.indexOf('Antes') < m.html.indexOf('>Hazte miembro<') && m.html.indexOf('>Hazte miembro<') < m.html.indexOf('Después'), 'y va donde está la marca');
  assert.match(m.text, /Antes\n\n.+\n.+\nHazte miembro: https:.+\n\nDespués/);
  assert.equal(campaignEmail(c, null, 'https://x.es/baja', { members: true }).html.match(/>Hazte miembro</g).length, 1, 'no se repite al final');
  assert.doesNotMatch(campaignEmail({ ...c, body: 'Solo texto' }, null, 'https://x.es/baja').html, />Hazte miembro</);
});

test('editor: el guion es válido y solo acepta imágenes propias o https', async () => {
  const { EDITOR_JS, EDITOR_CSS, cleanImage, cleanVideo } = await import('../api/_lib/newsletter/editorUi.js');
  new Function(EDITOR_JS); // lanza si el texto del guion no es JavaScript válido
  assert.doesNotMatch(EDITOR_JS + EDITOR_CSS, /<\/script|<\/style/i);
  assert.equal(cleanImage('/email/capas-que-faltan.jpg'), '/email/capas-que-faltan.jpg');
  assert.equal(cleanImage('https://a.es/f.png'), 'https://a.es/f.png');
  for (const bad of ['', null, '/email/../admin.jpg', '/otra/x.jpg', 'http://a.es/f.png', 'javascript:alert(1)', 'https://a.es/"><script>']) assert.equal(cleanImage(bad), null, String(bad));
  assert.equal(cleanVideo('abcdefghijk'), 'abcdefghijk'); assert.equal(cleanVideo('abc'), null);
});
