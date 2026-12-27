// Marco del panel /admin: el menú por grupos, a qué apartado pertenece cada pantalla y las piezas de cabecera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS, cleanQuery, findScreens, likeOf } from '../api/_lib/panel/search.js';
import { NAV, VIEW, btn, head, kpis, page, readSort, sectionOf, sortHead, sortPick } from '../api/_lib/panel/layout.js';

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
  assert.equal(routes.length, 14);
  assert.deepEqual(NAV.map(g => g.label), [undefined, 'Captar', 'Emails', 'Miembros', 'Contenido', 'Sistema']);
  assert.ok(!routes.includes('tools'), '«Herramientas» no está en el menú');
  assert.equal(sectionOf('tools'), 'Ajustes', 'se abre desde Ajustes y allí se marca');
  assert.match(render({ session: { csrf: 'c' }, route: 'tools' }), /<a href="\/admin\/settings" class="on" aria-current="page">/);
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

test('ordenar una lista paginada: solo claves permitidas, y el orden de siempre no viaja en la dirección', () => {
  const keys = ['persona', 'alta'];
  assert.deepEqual(readSort('persona', keys, '-alta'), { key: 'persona', dir: 1, value: 'persona' });
  assert.deepEqual(readSort('-persona', keys, '-alta'), { key: 'persona', dir: -1, value: '-persona' });
  assert.deepEqual(readSort('-alta', keys, '-alta'), { key: 'alta', dir: -1, value: '' });
  assert.deepEqual(readSort(undefined, keys, '-alta'), { key: 'alta', dir: -1, value: '' });
  assert.deepEqual(readSort('s.email; DROP TABLE x', keys, '-alta'), { key: 'alta', dir: -1, value: '' });
  assert.deepEqual(readSort(['persona', 'alta'], keys), { key: '', dir: 1, value: '' });
  assert.deepEqual(readSort('--persona', keys), { key: '', dir: 1, value: '' });
});

test('título de columna que ordena: la primera vez según el tipo de dato, la segunda al revés', () => {
  const url = (o) => `/admin/x?q=a&b&orden=${o}`;
  assert.equal(sortHead('Persona', 'persona', { key: 'alta', dir: -1 }, url), '<th><a class="th" href="/admin/x?q=a&amp;b&amp;orden=persona" title="Ordenar por Persona">Persona</a></th>');
  assert.match(sortHead('Se apuntó', 'alta', { key: 'persona', dir: 1 }, url, { desc: true }), /orden=-alta"/);
  assert.match(sortHead('Se apuntó', 'alta', { key: 'alta', dir: -1 }, url, { desc: true }), /^<th aria-sort="descending"><a class="th" href="[^"]*orden=alta"/);
  assert.match(sortHead('Estado', 'estado', { key: 'estado', dir: 1 }, url, { pick: 'st' }), /^<th aria-sort="ascending" data-pick="st"><a class="th" href="[^"]*orden=-estado"/);
  const pick = sortPick({ key: 'alta', dir: -1 }, [['persona', 'Persona'], ['alta', 'Se apuntó']]);
  assert.match(pick, /^<select name="orden" class="only-m"/);
  assert.equal(pick.match(/<option/g).length, 5);
  assert.match(pick, /<option value="-alta" selected>Se apuntó ↓<\/option>/);
  assert.equal(pick.match(/ selected/g).length, 1);
});

test('las pantallas del panel llevan el orden y filtro por columna; la de entrada, no', () => {
  const inside = render({ session: { csrf: 'c' }, path: '/admin/videos' }), login = render({});
  assert.match(inside, /Quitar filtros/); assert.match(inside, /data-nosort/);
  assert.doesNotMatch(login, /Quitar filtros/);
  // Los guiones van como texto, cada uno en su etiqueta, y tienen que ser JavaScript válido
  const scripts = [...render({ session: { csrf: 'c' }, path: '/admin/emails', script: ['var a=1;', 'var b=2;'] }).matchAll(/<script nonce="n">([^]*?)<\/script>/g)].map(m => m[1]);
  assert.equal(scripts.length, 7); assert.deepEqual(scripts.slice(-2), ['var a=1;', 'var b=2;']);
  for (const js of scripts) assert.doesNotThrow(() => new Function(js));
  assert.ok(scripts.some(js => js.includes('Quitar filtros')));
});

test('ningún guion de página sale del texto de una función', async () => {
  // Al publicar, el empaquetador reescribe las funciones (les mete llamadas a utilidades suyas, como __name) y su texto deja de funcionar
  // en el navegador. Pasó con el PR #124: en local iba bien y en la web real se quedó el panel sin visor ni buscadores.
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = readdirSync('api', { recursive: true }).filter(f => f.endsWith('.js')).map(f => `api/${f}`);
  assert.ok(files.includes('api/_lib/panel/layout.js'));
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /\$\{\s*[\w.]+\s*\}\s*\)\s*\(|\.toString\(\)\s*\}\s*\)\s*\(/, f);
});

test('lo que no es del panel se abre en el visor, dentro del panel', () => {
  // Pedido por Alfonso: que las cosas se vean siempre dentro, en una ventana, y no en otra pestaña
  assert.equal(btn('Ver la web', { href: '/', view: 'capacero3d.com' }), `<a class="btn" href="/" ${VIEW} data-title="capacero3d.com">Ver la web</a>`);
  assert.equal(btn('Ver', { href: '/x', view: true }), `<a class="btn" href="/x" ${VIEW}>Ver</a>`);
  assert.match(VIEW, /^data-view /); assert.match(VIEW, /target="_blank"/); // si el guion faltara, se abre aparte
  const inside = render({ session: { csrf: 'c' }, path: '/admin' });
  assert.match(inside, /<a href="\/" data-view [^>]*data-title="capacero3d.com">/);
  assert.match(inside, /a\[data-view\]/);
  assert.doesNotMatch(render({}), /a\[data-view\]/);
});

test('buscador: encuentra pantallas sin acentos ni mayúsculas, y el menú lo lleva arriba', () => {
  const names = (q) => findScreens(q).map(([n]) => n);
  assert.deepEqual(names('estadisticas'), ['Estadísticas', 'Estadísticas de los emails']);
  assert.deepEqual(names('  GUÍA '), ['Enlace de la guía']);
  assert.equal(names('copia')[0], 'Copias de seguridad');
  assert.ok(names('precio').includes('Niveles, precios y plazas') && names('teleprompter').includes('Herramientas'));
  assert.deepEqual(names('miembro lista'), ['Subir lista de miembros']);
  assert.deepEqual([names(''), names('zzzz')], [[], []]);
  assert.equal(cleanQuery(['  a   b  ', 'x']), 'a b');
  assert.equal(cleanQuery('x'.repeat(200)).length, 80);
  assert.equal(likeOf('50%_a\\'), '%50\\%\\_a\\\\%');
  // Cada apartado del menú se puede encontrar por su nombre.
  for (const [p, label] of NAV.flatMap((g) => g.items)) assert.ok(SCREENS.some(([, href]) => href === `/admin${p ? '/' + p : ''}`), label);
  const html = render({ session: { csrf: 'c' }, route: 'buscar' });
  assert.ok(html.includes('<form class="find" method="get" action="/admin/buscar" role="search">') && html.includes('<a class="s" href="/admin/buscar"'));
  assert.equal(sectionOf('buscar'), 'Buscar');
});

test('el menú usa palabras llanas', () => {
  const labels = NAV.flatMap((g) => g.items.map(([, l]) => l));
  assert.ok(labels.includes('Historial de cambios') && !labels.includes('Auditoría'));
  assert.equal(findScreens('auditoria')[0][0], 'Historial de cambios', 'quien busque el nombre de antes lo encuentra');
});
