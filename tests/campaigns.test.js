// Campañas de la web: qué se guarda, a quién le sale cada una y dónde se coloca.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../src/campaign/model.js';
import { BLANK, TEMPLATES } from '../src/campaign/templates.js';
import { covers, deviceFor, placeOf } from '../src/campaign/render.js';
import { sniff } from '../api/_lib/campaigns/adminUi.js';
import { SIGNUP_PLACES } from '../src/utils/newsletterCopy.js';

const rules = (r = {}) => M.cleanRules(r);
const camp = (id, r) => ({ id, design: TEMPLATES[0].design, rules: rules(r) });
const visit = { device: 'd', page: 'portada', signed: false };

test('las plantillas ya están limpias, completas y con las letras publicadas', () => {
  for (const t of TEMPLATES) {
    assert.deepEqual(M.cleanDesign(t.design), t.design, t.key);
    assert.equal(new Set(t.design.items.map((i) => i.id)).size, t.design.items.length, `${t.key}: identificadores repetidos`);
    if (t.key !== 'foto') assert.deepEqual(M.problems(t.design, rules()), [], t.key);
  }
  for (const f of Object.values(M.FONTS)) assert.ok(fs.existsSync(new URL(`../public${f[2]}`, import.meta.url)), f[2]);
  assert.equal(SIGNUP_PLACES[M.CAMPAIGN_SOURCE], 'campana');
});

test('nada de lo que se guarda puede colar código ni direcciones raras', () => {
  const d = M.cleanDesign({ win: { x: 'red;background:url(//malo)', enter: '__proto__', pos: { d: 'constructor' } }, card: { bg: { type: 'imagen', src: 'javascript:alert(1)' }, d: { w: 1e9 } }, items: [
    { type: 'imagen', src: 'x" onerror="alert(1)', d: { x: 'NaN' } }, { type: 'boton', text: '<b>hola</b>', act: { type: 'url', url: 'javascript:alert(1)' } }, { type: 'script' }, null, { type: 'video', src: 'https://a.com/v.mp4' }
  ] });
  assert.ok(!/javascript:|onerror|url\(/.test(JSON.stringify(d)));
  assert.ok(Object.hasOwn(M.WINDOW_ENTER, d.win.enter) && Object.hasOwn(M.POSITIONS, d.win.pos.d));
  assert.ok(d.items.every((i) => ['imagen', 'boton', 'video'].includes(i.type)) && d.card.d.w < 5000);
  assert.deepEqual(M.cleanDesign(d), d, 'limpiar dos veces da lo mismo');
  assert.equal(M.cleanDesign({ items: Array.from({ length: 90 }, () => ({ type: 'texto', text: 'a' })) }).items.length, M.MAX_ITEMS);
  assert.deepEqual(M.cleanDesign(null).items, []);
});

test('avisa de lo que falta antes de activarla', () => {
  assert.match(M.problems(BLANK, rules())[0], /vacía/);
  const d = M.cleanDesign({ items: [{ type: 'imagen' }] });
  assert.match(M.problems(d, rules())[0], /sin elegir/);
  assert.match(M.problems(M.cleanDesign({ items: [{ type: 'texto', text: 'a' }] }), rules({ whole: false }))[0], /No se puede pulsar/);
  assert.match(M.problems(M.cleanDesign({ items: [{ type: 'texto', text: 'a' }] }), rules({ act: { type: 'url' } }))[0], /dirección/);
});

test('a cada visita le toca la primera que cumple sus reglas', () => {
  const choose = (list, v = {}) => M.chooseCampaign(list, { ...visit, ...v })?.id ?? null;
  assert.equal(choose([camp('1', { devices: 'm' }), camp('2')]), '2');
  assert.equal(choose([camp('1', { pages: 'portada' })], { page: 'video' }), null);
  assert.equal(choose([camp('1')], { signed: true }), null, 'a quien ya se apuntó no se le pide el email otra vez');
  assert.equal(choose([camp('1', { signed: true })], { signed: true }), '1');
  assert.equal(choose([camp('1', { act: { type: 'url', url: 'https://a.com' } })], { signed: true }), TEMPLATES[0].design.items.some((i) => i.act?.type === 'guia') ? null : '1');
  const now = Date.parse('2026-12-26T22:30:00Z'); // 23:30 en Madrid
  assert.equal(choose([camp('1', { freq: 'dia' })], { now, seen: { 1: now - 3600e3 } }), null);
  assert.equal(choose([camp('1', { freq: 'dia' })], { now: now + 3600e3, seen: { 1: now } }), '1', 'el día cambia a medianoche de Madrid');
  assert.equal(choose([camp('1', { freq: 'una' })], { seen: { 1: 5 } }), null);
  assert.equal(choose([camp('1', { freq: 'siempre' })], { seen: { 1: 5 } }), '1');
});

test('cabe entera en cualquier pantalla y en cualquier posición', () => {
  for (const [vw, vh] of [[320, 480], [390, 700], [844, 390], [1366, 640], [2560, 1300]]) for (const pos of Object.keys(M.POSITIONS)) for (const t of TEMPLATES) {
    const dev = deviceFor(vw), d = structuredClone(t.design); d.win.pos[dev] = pos;
    const p = placeOf(d, dev, vw, vh);
    assert.ok(p.w <= vw + 0.01 && p.h <= vh + 0.01 && d.card[dev].w * p.k <= vw + 0.01, `${t.key} ${pos} ${vw}x${vh}`);
  }
  assert.ok(covers('centro') && !covers('abajo'));
});

test('el tipo de archivo se mira por dentro, no por el nombre', () => {
  assert.equal(sniff(Buffer.from('\x89PNG\r\n\x1a\n....', 'latin1')), 'png');
  assert.equal(sniff(Buffer.from('....ftypisom', 'latin1')), 'mp4');
  assert.equal(sniff(Buffer.from('<svg onload=alert(1)>')), null);
  assert.equal(sniff(Buffer.from('<html>')), null);
});
