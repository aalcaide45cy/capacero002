import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../api/_lib/newsletter/config.js';
import { project, queueBlock, weekday } from '../api/_lib/newsletter/schedule.js';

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

test('calendario: mil plantillas se reparten rápido y sin repetir', () => {
  const t = Date.now(), all = project(DEFAULTS, plan(), queue(1000), '2027-01-01', '2037-01-01');
  assert.equal(all.length, 1000); assert.equal(new Set(all.map(e => e.t.id)).size, 1000); assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`);
});
