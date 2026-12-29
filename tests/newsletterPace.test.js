import assert from 'node:assert/strict';
import test from 'node:test';
import { hourlyCap, hourlyCaps } from '../api/_lib/newsletter/campaigns.js';

test('el tope por hora sube solo y nunca llega al de IONOS', () => {
  const ionos = (days) => days <= 7 ? 50 : days <= 14 ? 100 : days <= 30 ? 400 : 500;
  for (let d = 0; d < 60; d++) {
    const c = hourlyCaps(Date.parse('2026-12-24T12:00:00Z') + d * 86400000);
    assert.ok(c.hourly < c.guideHourly && c.guideHourly < ionos(d), `día ${d}`);
  }
  assert.deepEqual(['2026-12-31', '2027-01-02', '2027-01-09', '2027-01-25'].map(d => hourlyCaps(Date.parse(`${d}T17:30:00Z`)).hourly), [30, 70, 340, 430]);
  assert.ok(hourlyCap(true) > hourlyCap());
});
