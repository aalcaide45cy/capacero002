// Marco del panel /admin: el menú por grupos, a qué apartado pertenece cada pantalla y las piezas de cabecera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV, btn, head, kpis, page, sectionOf } from '../api/_lib/panel/layout.js';

const render = (opts) => {
  let html = '';
  const res = { status() { return res; }, setHeader() { return res; }, send(b) { html = b; return res; } };
  page(res, 'Prueba', '<p>cuerpo</p>', { nonce: 'n', ...opts });
  return html;
};

test('cada pantalla sabe a qué apartado del menú pertenece', () => {
  assert.equal(sectionOf(''), 'Inicio');
  assert.equal(sectionOf('emails/templates'), 'Newsletter');
  assert.equal(sectionOf('subscribers'), 'Suscriptores');
  assert.equal(sectionOf('no-existe'), '');
  const routes = NAV.flatMap(g => g.items.map(([p]) => p));
  assert.equal(new Set(routes).size, routes.length, 'ningún apartado repetido');
  assert.equal(routes.length, 13);
});

test('el menú marca el apartado actual, agrupa y avisa con un número', () => {
  const html = render({ session: { csrf: 'c<1>' }, route: 'emails/stats', badges: { collaborations: 3, videos: 0 } });
  assert.match(html, /<a href="\/admin\/emails" class="on" aria-current="page">/);
  assert.equal(html.match(/class="on"/g).length, 1);
  for (const g of NAV) if (g.label) assert.ok(html.includes(`<div class="sect">${g.label}</div>`), g.label);
  assert.match(html, /Colaboraciones<\/span><b class="badge">3<\/b>/);
  assert.doesNotMatch(html, /Vídeos<\/span><b class="badge">/);
  assert.ok(html.includes('value="c&lt;1&gt;"') && html.includes('data-nav-open'));
  assert.match(html, /<span>Newsletter<\/span><\/button>/, 'el móvil dice en qué apartado estás');
});

test('sin sesión no hay menú', () => {
  const html = render({});
  assert.ok(!html.includes('class="menu"') && html.includes('class="auth"'));
});

test('cabecera, botones y cifras', () => {
  const h = head('Vídeos', { sub: 'Texto', back: ['/admin/x?a="1"', 'Atrás <'], actions: btn('Añadir', { open: 'nuevo', ic: 'plus' }) });
  assert.ok(h.includes('<h1>Vídeos</h1>') && h.includes('<p class="sub">Texto</p>'));
  assert.ok(h.includes('href="/admin/x?a=&quot;1&quot;"') && h.includes('Atrás &lt;'));
  assert.ok(h.includes('href="#nuevo" data-open="nuevo"'));
  assert.ok(btn('Web', { href: '/', blank: true }).includes('target="_blank" rel="noopener"'));
  const k = kpis([['Uno', '1'], null, ['Dos', '2', 'nota', '/admin/videos']]);
  assert.equal(k.match(/class="card"/g).length, 2);
  assert.ok(k.includes('<a class="card" href="/admin/videos">') && k.includes('nota'));
});
