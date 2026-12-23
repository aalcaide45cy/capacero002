import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.ADMIN_ENC_KEY ||= crypto.randomBytes(32).toString('base64');
const { bodyToHtml, bodyToText, campaignEmail, cleanEmail, oneLine, readUnsubToken, unsubToken } = await import('../api/_lib/newsletter/core.js');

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
  assert.match(html, /href="https:\/\/www\.capacero3d\.com\/video\/x"/);
  assert.doesNotMatch(html, /href="javascript/);
  assert.equal(bodyToText('**a** [b](https://c.es)'), 'a b (https://c.es)');
});
test('cada email lleva enlace de baja y el vídeo elegido', () => {
  const m = campaignEmail({ subject: 'S', preheader: 'P', body: 'Hola' }, { title: 'A <b>', slug: 'a-b', youtube_id: 'abcdefghijk' }, 'https://x.es/baja?t=1');
  for (const part of [m.html, m.text]) { assert.match(part, /https:\/\/x\.es\/baja\?t=1/); assert.match(part, /\/video\/a-b/); }
  assert.match(m.html, /A &lt;b&gt;/);
  assert.equal(oneLine('a\r\nBcc: b', 50), 'a Bcc: b');
});
