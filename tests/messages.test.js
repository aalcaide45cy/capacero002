import test from 'node:test';
import assert from 'node:assert/strict';
import { FILL_JS, MESSAGES_JS } from '../api/_lib/messages/adminUi.js';
import { isPerson, joinRedirect } from '../api/_lib/messages/join.js';

const fill = new Function(`${FILL_JS};return fill`)();

test('mensajes: las marcas vacías desaparecen sin dejar huecos', () => {
  const t = '¡Hola, {nombre}! Gracias.\n\n{frase}\n\nAquí:\n{enlace}';
  assert.equal(fill(t, '', '', 'L'), '¡Hola! Gracias.\n\nAquí:\nL');
  assert.equal(fill(t, ' Ana ', 'Baja a 20 $& mm', 'L'), '¡Hola, Ana! Gracias.\n\nBaja a 20 $& mm\n\nAquí:\nL');
  assert.equal(fill('No te preocupes, {nombre}, no hace falta', '', '', 'L'), 'No te preocupes, no hace falta');
  assert.equal(fill('Te entiendo, {nombre}, y sigo', 'Ana', '', 'L'), 'Te entiendo, Ana, y sigo');
  assert.equal(fill('Hola, {nombre}. Gracias', '', '', 'L'), 'Hola. Gracias');
  assert.equal(fill('{guia} {enlace}', '', '', 'L', 'G?r=ig'), 'G?r=ig L');
  assert.doesNotThrow(() => new Function(MESSAGES_JS));
});

const req = (ua, method = 'GET', extra = {}) => ({ method, headers: { 'user-agent': ua, ...extra } });
test('unirme: cuenta personas y no robots de vista previa', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ';
  for (const ua of [ios + 'Instagram 390.0.0.1', ios + '[FBAN/FBIOS;FBAV/500.0]', ios + 'musical_ly_38 BytedanceWebview/d8a21c6', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36']) assert.equal(isPerson(req(ua)), true, ua);
  for (const ua of ['', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'WhatsApp/2.23.20.0 A long agent', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', 'TelegramBot (like TwitterBot) xxxxx', 'Mozilla/5.0 (compatible; Bytespider; x@bytedance.com)', 'Mozilla/5.0 (compatible; Googlebot/2.1)']) assert.equal(isPerson(req(ua)), false, ua);
  assert.equal(isPerson(req(ios + 'Safari', 'HEAD')), false);
  assert.equal(isPerson(req(ios + 'Safari', 'GET', { 'sec-purpose': 'prefetch' })), false);
});

test('unirme: los botones de la web se cuentan aparte', async () => {
  const seen = [];
  const res = { setHeader() { return res; }, status() { return res; }, end() { return res; } };
  const pool = { query: async (_, params) => { seen.push(params[0]); } };
  for (const net of ['web', 'ig', 'nada']) await joinRedirect(req('Mozilla/5.0 (Windows NT 10.0) Chrome/143'), res, net, () => pool);
  assert.deepEqual(seen, ['web', 'ig', 'otro']);
});

test('unirme: redirige aunque la base falle', async () => {
  const out = { headers: {} };
  const res = { setHeader(k, v) { out.headers[k] = v; return res; }, status(s) { out.status = s; return res; }, end() { return res; } };
  await joinRedirect(req('Mozilla/5.0 (Windows NT 10.0) Chrome/143'), res, 'ig', () => { throw new Error('sin base'); });
  assert.equal(out.status, 302);
  assert.match(out.headers.Location, /^https:\/\/www\.youtube\.com\/channel\/.+\/join$/);
});
