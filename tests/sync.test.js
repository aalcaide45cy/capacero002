import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryFromTitle, fixChannelHandle, fetchPublicVideos } from '../api/_lib/youtube.js';
import { releaseVideo } from '../api/_lib/delay.js';
import { assignCategories, refreshKnownVideos } from '../api/_lib/sync.js';

const item = (id, privacyStatus = 'public', description = 'desc') => ({ id, snippet: { description }, statistics: { viewCount: '5' }, status: { privacyStatus } });
function mockYouTube(t, reply) {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => reply(new URL(url).searchParams.get('id').split(','));
}
const json = (items) => ({ ok: true, json: async () => ({ items }) });
function fakePool(rows) {
  const updates = [];
  return { updates, query: async (sql, params) => {
    if (sql.startsWith('SELECT')) return { rows };
    updates.push({ id: params[0], off: sql.includes('yt_public = false'), description: params[5] });
    return { rowCount: 1 };
  } };
}
const row = (youtube_id, o = {}) => ({ youtube_id, description: 'desc', yt_public: true, hidden: false, delay_hold: false, ...o });

test('fixChannelHandle: corrige la mención y respeta enlaces, hashtags y otros nombres', () => {
  assert.equal(fixChannelHandle('suscríbete a @CapaCero3D, y (@capacero3d).'), 'suscríbete a @capacero0, y (@capacero0).');
  for (const s of ['@capacero0', '#CapaCero3D', 'https://www.tiktok.com/@capacero3d', 'hola@capacero3d.com', '@capacero3d_x', '@capa_cero']) assert.equal(fixChannelHandle(s), s);
  assert.equal(fixChannelHandle(null), '');
});

test('fetchPublicVideos: solo públicos, por lotes de 50, y error si falla un lote', async (t) => {
  let calls = 0;
  mockYouTube(t, (ids) => { calls++; return json(ids.map((id, i) => item(id, i === 0 ? 'unlisted' : 'public'))); });
  const ids = Array.from({ length: 60 }, (_, i) => `v${i}`);
  const live = await fetchPublicVideos(ids, 'k');
  assert.equal(calls, 2);
  assert.equal(live.size, 58);
  assert.ok(!live.has('v0') && !live.has('v50'));
  globalThis.fetch = async () => ({ ok: false, status: 403 });
  await assert.rejects(fetchPublicVideos(ids, 'k'), /403/);
});

test('refreshKnownVideos: retira privados y ocultos, recupera los que vuelven y refresca la descripción', async (t) => {
  mockYouTube(t, () => json([item('a'), item('b', 'unlisted'), item('d', 'public', 'nueva, de @CapaCero3D')]));
  const pool = fakePool([row('a'), row('b'), row('c'), row('d', { yt_public: false })]);
  const r = await refreshKnownVideos(pool, ['a', 'b', 'c', 'd'], 'k');
  assert.deepEqual(r.unpublished, ['b', 'c']);
  assert.deepEqual(r.republished, ['d']);
  assert.equal(r.needsDeploy, true);
  assert.equal(pool.updates.find(u => u.id === 'd').description, 'nueva, de @capacero0');
});

test('refreshKnownVideos: sin cambios visibles no despliega; un vídeo recién insertado no se toca', async (t) => {
  mockYouTube(t, () => json([item('a')]));
  const pool = fakePool([row('a'), row('nuevo'), row('retenido', { delay_hold: true })]);
  const r = await refreshKnownVideos(pool, ['a', 'retenido'], 'k');
  assert.equal(r.needsDeploy, false);
  assert.deepEqual(r.unpublished, ['retenido']);
  assert.ok(!pool.updates.some(u => u.id === 'nuevo'));
});

test('refreshKnownVideos: si YouTube no devuelve ningún público, no cambia nada', async (t) => {
  mockYouTube(t, () => json([]));
  const pool = fakePool([row('a')]);
  await assert.rejects(refreshKnownVideos(pool, ['a'], 'k'));
  assert.equal(pool.updates.length, 0);
});

test('releaseVideo: publica solo el vídeo pedido y no hace nada si no estaba retenido', async () => {
  const calls = [];
  const pool = (rows) => ({ query: async (sql, params) => { calls.push({ sql, params }); return { rows: sql.startsWith('UPDATE') ? rows : [] }; } });
  const rel = await releaseVideo(pool([{ youtube_id: 'a', slug: 's', title: 't' }]), 'a');
  assert.equal(rel.slug, 's');
  assert.equal(rel.notificationsQueued, 0);
  assert.match(calls[0].sql, /youtube_id = \$1 AND delay_hold/);
  assert.deepEqual(calls[0].params, ['a']);
  calls.length = 0;
  assert.equal(await releaseVideo(pool([]), 'b'), null);
  assert.equal(calls.length, 1);
});

test('assignCategories: curso si está en su lista (con varias páginas); si no, por el título; con dudas, nada', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => {
    const second = new URL(url).searchParams.get('pageToken') === 'p2';
    return { ok: true, json: async () => ({ items: (second ? ['leccion'] : ['tardia']).map(videoId => ({ contentDetails: { videoId } })), nextPageToken: second ? undefined : 'p2' }) };
  };
  const updates = {};
  const pool = { query: async (sql, params) => {
    if (sql.startsWith('SELECT')) return { rows: [
      { youtube_id: 'leccion', title: 'Truco de costuras' }, { youtube_id: 'tardia', title: 'Truco', category: 'Trucos Rápidos' },
      { youtube_id: 'ams', title: 'Truco para el AMS' }, { youtube_id: 'yaAuto', title: 'Láser', category: 'Trucos Rápidos' }, { youtube_id: 'duda', title: 'Mi taller' }] };
    updates[params[0]] = JSON.parse(params[1]);
    return { rows: [{ hidden: false, delay_hold: false, yt_public: true }] };
  } };
  assert.equal(await assignCategories(pool, 'k'), 3);
  assert.deepEqual(updates, { leccion: { category: 'Curso BambuStudio' }, tardia: { category: 'Curso BambuStudio' }, ams: { category: 'Multicolor y AMS', categoryAuto: true } });
  globalThis.fetch = async () => ({ ok: false, status: 500 });
  await assert.rejects(assignCategories(pool, 'k'), /500/);
});

test('categoryFromTitle: un tema claro da categoría; ninguno o varios, no', () => {
  const cases = {
    'SolidCraft vs Fusion 360: ¿El fin del diseño paramétrico caro?': 'Fusion 360', 'AlgoLaser Pixi 10W: ¿La mejor láser?': 'Grabado Láser',
    'P3C vs H3C: ¿Vale la pena el nuevo combo?': 'Multicolor y AMS', 'Soportes manuales en Bambu Studio': 'Perfiles y Calibración',
    'Diseña piezas que encajan: el secreto de las tolerancias': 'Modelado 3D', 'Truco Filmora: anclar subtítulos': 'Trucos Rápidos',
    'Qué impresora regalar esta Navidad': null, 'Diseña soportes sin marcas': null, '': null
  };
  for (const [title, category] of Object.entries(cases)) assert.equal(categoryFromTitle(title), category, title);
});
