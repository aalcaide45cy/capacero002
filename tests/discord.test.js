import test from 'node:test';
import assert from 'node:assert/strict';
import { levelForRole, memberRoles, memberFromRoles, buildDiscordAuthUrl, discordRedirectUri } from '../api/_lib/access/discord.js';

const LEVELS = [
  { level_id: '*', name: 'Cualquier miembro' }, { level_id: 'L1', name: 'Primera Capa' }, { level_id: 'L2', name: 'Taller Pro-Oferta inicial' },
  { level_id: 'L3', name: 'Taller Pro' }, { level_id: 'L4', name: 'Dios del 3D - Mecenas 3D' }
];
const yt = (id, name, position) => ({ id, name, position, managed: true, tags: { integration_id: '9' } });

test('levelForRole reconoce los niveles sin confundir los dos Taller Pro', () => {
  assert.equal(levelForRole('YouTube Member: Primera Capa', LEVELS), 'L1');
  assert.equal(levelForRole('YouTube Member: Taller Pro-Oferta inicial', LEVELS), 'L2');
  assert.equal(levelForRole('YouTube Member: Taller Pro', LEVELS), 'L3');
  assert.equal(levelForRole('miembro de youtube:  DIOS del 3D - Mecenas 3D', LEVELS), 'L4');
  assert.equal(levelForRole('YouTube Member', LEVELS), null);
  assert.equal(levelForRole('NoTaller Pro', LEVELS), null);
});

test('memberRoles solo acepta roles de la integración: uno creado a mano con el mismo nombre no cuenta', () => {
  const roles = memberRoles([
    { id: '1', name: '@everyone', position: 0, managed: false }, yt('2', 'YouTube Member', 1), yt('3', 'YouTube Member: Taller Pro', 3),
    { id: '4', name: 'Taller Pro', position: 9, managed: false }, { id: '5', name: 'Bot', position: 8, managed: true, tags: { bot_id: '7' } },
    { id: '6', name: 'Booster', position: 7, managed: true, tags: { premium_subscriber: null } }
  ], LEVELS);
  assert.deepEqual(roles.map(r => [r.id, r.level_id]), [['3', 'L3'], ['2', null]]);
});

test('memberFromRoles: sin rol no es miembro; el rol general es miembro sin nivel; vale el nivel puesto a mano', () => {
  const cfg = { roles: memberRoles([yt('2', 'YouTube Member', 1), yt('3', 'YouTube Member: Taller Pro', 3), yt('4', 'YouTube Member: Primera Capa', 2)], LEVELS), overrides: {} };
  assert.equal(memberFromRoles(['99'], cfg), null);
  assert.deepEqual(memberFromRoles(['2'], cfg), { level_ids: [], highest_level_name: null });
  assert.deepEqual(memberFromRoles(['4', '2', '3'], cfg), { level_ids: ['L3', 'L1'], highest_level_name: 'Taller Pro' });
  assert.deepEqual(memberFromRoles(['3'], { ...cfg, overrides: { 3: 'L4' } }).level_ids, ['L4']);
  assert.deepEqual(memberFromRoles(['3'], { ...cfg, overrides: { 3: null } }).level_ids, []);
});

test('la autorización pide solo «identify», con PKCE y la dirección de vuelta propia', () => {
  const ru = discordRedirectUri('https://www.capacero3d.com/api/auth/callback');
  assert.equal(ru, 'https://www.capacero3d.com/api/auth/discord-callback');
  const q = new URL(buildDiscordAuthUrl({ clientId: 'c', redirectUri: ru, state: 's', challenge: 'h' })).searchParams;
  assert.equal(q.get('scope'), 'identify'); assert.equal(q.get('code_challenge_method'), 'S256'); assert.equal(q.get('redirect_uri'), ru);
});
