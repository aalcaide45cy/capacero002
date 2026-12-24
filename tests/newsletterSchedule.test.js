import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../api/_lib/newsletter/config.js';
import { fillYear, nextYearly, project, queueBlock, weekday } from '../api/_lib/newsletter/schedule.js';

const plan = (o = {}) => ({ pins: new Map(), skips: new Set(), last: null, sent: [], ...o });
const queue = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
const run = (cfg, p, from, to, n = 50) => project({ ...DEFAULTS, ...cfg }, p, queue(n), from, to).map(e => `${e.day.slice(5)}:${e.t.id}${e.pinned ? '*' : ''}`);

test('calendario: ritmo, días de la semana y tope', () => {
  assert.equal(weekday('2026-12-28'), 1); assert.equal(weekday('2027-01-03'), 7);
  assert.deepEqual(run({}, plan(), '2027-01-01', '2027-01-10'), ['01-01:1', '01-04:2', '01-07:3', '01-10:4']);
  assert.deepEqual(run({}, plan({ last: '2026-12-31', sent: ['2026-12-31'] }), '2027-01-01', '2027-01-04'), ['01-03:1']);
  assert.deepEqual(run({ every: 1, days: [2, 4] }, plan(), '2027-01-01', '2027-01-15'), ['01-05:1', '01-07:2', '01-12:3', '01-14:4']);
  assert.deepEqual(run({ every: 1, max: 2 }, plan(), '2027-01-01', '2027-01-09'), ['01-01:1', '01-02:2', '01-08:3', '01-09:4']);
  assert.deepEqual(run({}, plan(), '2027-01-01', '2027-02-01', 2), ['01-01:1', '01-04:2'], 'la cola se acaba y no se repite nada');
});

test('calendario: fijar, quitar y pausar', () => {
  const pin = { id: 'P' };
  // Al mover uno a dos días después, la cola no se mete justo antes; después sigue el ritmo
  assert.deepEqual(run({}, plan({ pins: new Map([['2027-01-06', pin]]) }), '2027-01-01', '2027-01-12'), ['01-01:1', '01-06:P*', '01-09:2', '01-12:3']);
  // Lo fijado sale aunque el día esté desmarcado o el tope lleno
  assert.deepEqual(run({ every: 1, max: 1, days: [1] }, plan({ pins: new Map([['2027-01-05', pin]]) }), '2027-01-04', '2027-01-05'), ['01-04:1', '01-05:P*']);
  // Quitar un día gasta el turno, y el email de ese día pasa al siguiente
  assert.deepEqual(run({}, plan({ skips: new Set(['2027-01-04']) }), '2027-01-01', '2027-01-10'), ['01-01:1', '01-07:2', '01-10:3']);
  assert.equal(queueBlock(DEFAULTS, plan({ skips: new Set(['2027-01-04']) }), '2027-01-04'), 'quitado a mano');
  assert.deepEqual(run({ pauses: [{ from: '2027-01-03', to: '2027-01-08' }] }, plan(), '2027-01-01', '2027-01-12'), ['01-01:1', '01-09:2', '01-12:3']);
});

test('felicitaciones: cada año en su día, por encima de pausas y de lo fijado', () => {
  const greetings = new Map([['12-24', { id: 'N', subject: 'Feliz Navidad' }], ['12-31', { id: 'F', subject: 'Feliz {año_nuevo}' }], ['01-05', { id: 'R', subject: 'Reyes' }]]), pins = new Map([['2027-01-02', { id: 'C' }], ['2026-12-31', { id: 'X' }]]);
  const cfg = { ...DEFAULTS, pauses: [{ from: '2026-12-24', to: '2027-01-01' }] }, all = project(cfg, plan({ greetings, pins }), queue(200), '2026-12-24', '2028-01-05');
  assert.deepEqual(all.slice(0, 6).map(e => `${e.day}:${e.t.id}`), ['2026-12-24:N', '2026-12-31:F', '2027-01-02:C', '2027-01-05:R', '2027-01-08:1', '2027-01-11:2']);
  assert.equal(all[1].t.subject, 'Feliz 2027');
  assert.deepEqual(all.filter(e => e.greeting).map(e => e.day), ['2026-12-24', '2026-12-31', '2027-01-05', '2027-12-24', '2027-12-31', '2028-01-05']);
  assert.equal(new Set(all.map(e => e.day)).size, all.length);
  assert.deepEqual(project(cfg, plan({ greetings, skips: new Set(['2026-12-24']) }), [], '2026-12-24', '2026-12-31').map(e => e.t.id), ['F'], 'se puede quitar un día');
  assert.equal(fillYear('{año} y {año_nuevo}', '2026-12-31'), '2026 y 2027');
  assert.equal(fillYear('Hola{solo 2026}, oferta de {año}{/solo}.{solo 2027} Otra{/solo}', '2026-12-24'), 'Hola, oferta de 2026.'); assert.equal(fillYear('Hola{solo 2026}, oferta{/solo}.', '2027-12-24'), 'Hola.');
  assert.deepEqual([nextYearly('12-24', '2026-12-24'), nextYearly('01-05', '2026-12-24')], ['2026-12-24', '2027-01-05']);
});

test('calendario: mil plantillas se reparten rápido y sin repetir', () => {
  const t = Date.now(), all = project(DEFAULTS, plan(), queue(1000), '2027-01-01', '2037-01-01');
  assert.equal(all.length, 1000); assert.equal(new Set(all.map(e => e.t.id)).size, 1000); assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`);
});
