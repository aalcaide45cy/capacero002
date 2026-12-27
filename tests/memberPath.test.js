// Camino a miembro (/admin/camino): periodos admitidos y cómo se dice si una cifra sube o baja.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ORIGINS, PATH_PERIODS, delta, readDays } from '../api/_lib/panel/memberPath.js';

test('solo se admiten los periodos de la pantalla; cualquier otra cosa son 30 días', () => {
  for (const p of PATH_PERIODS) assert.equal(readDays(String(p)), p);
  for (const bad of [undefined, '', '0', '31', '7; DROP TABLE x', ['7', '90'], '-7']) assert.equal(readDays(bad), 30);
});

test('la comparación con el periodo anterior se lee de un vistazo', () => {
  assert.equal(delta(5, 5), 'Igual que antes');
  assert.equal(delta(0, 0), 'Igual que antes');
  assert.match(delta(15000, 3000), /class="ok">▲ 12\.000 más<\/span> · antes 3000$/);
  assert.match(delta(2, 9), /class="bad">▼ 7 menos<\/span> · antes 9$/);
});

test('cada origen de las pulsaciones sale una sola vez', () => {
  const keys = ORIGINS.map(([k]) => k);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.includes('web') && keys.includes('email') && keys.includes('ig'));
});
