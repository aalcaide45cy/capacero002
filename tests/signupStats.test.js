import test from 'node:test';
import assert from 'node:assert/strict';

test('los recuentos de captación respetan las cookies, no repiten y completan los pasos anteriores', async () => {
  const box = {};
  globalThis.localStorage = { getItem: (k) => box[k] ?? null };
  const { countSignup, takeSignupCounts } = await import('../src/utils/signupStats.js');
  const steps = () => takeSignupCounts().map((c) => `${c.place} ${c.step} ${c.hook}`);
  countSignup('web: portada', 'view', 'A');
  assert.deepEqual(steps(), [], 'sin permiso no cuenta nada');
  box.cookieConsent_CapaCero = 'accepted';
  countSignup('web: portada', 'view', 'A'); countSignup('web: portada', 'view', 'A');
  assert.deepEqual(steps(), ['linea view A']);
  countSignup('web: portada', 'sent', 'A'); countSignup('web: portada', 'close', 'A'); countSignup('otra', 'view');
  assert.deepEqual(steps(), ['linea open A', 'linea fill A', 'linea sent A'], 'cerrar tras apuntarse no cuenta');
  countSignup('web: ventana', 'view'); countSignup('web: ventana', 'close');
  assert.deepEqual(steps(), ['ventana view ', 'ventana close ']);
  delete globalThis.localStorage;
});
