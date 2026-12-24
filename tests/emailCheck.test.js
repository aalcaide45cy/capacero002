import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEmail } from '../src/utils/emailCheck.js';
import { domainReceives } from '../api/_lib/emailDomain.js';

test('email: lo que seguro está mal se corrige y no se envía', () => {
  const fixes = {
    'ana@gmail.con': 'ana@gmail.com', 'Ana@Gmial.com': 'ana@gmail.com', 'ana@gmai.con': 'ana@gmail.com', 'ana@hotmial.es': 'ana@hotmail.es', 'ana@outlok.es': 'ana@outlook.es',
    'ana@empresa.con': 'ana@empresa.com', 'ana@gmail': 'ana@gmail.com', 'ana@gmailcom': 'ana@gmail.com', 'ana@gmail,com': 'ana@gmail.com', 'ana@gmail..com': 'ana@gmail.com',
    'ana@@gmail.com': 'ana@gmail.com', 'anagmail.com': 'ana@gmail.com', 'ana @gmail.com': 'ana@gmail.com', 'ana@gmail.com.': 'ana@gmail.com', 'ana@yaho.com': 'ana@yahoo.com', 'ana@tienda.nett': 'ana@tienda.net'
  };
  for (const [bad, good] of Object.entries(fixes)) assert.deepEqual(checkEmail(bad), { sure: true, suggestion: good }, bad);
  for (const bad of ['ana', 'ana@', '@gmail.com', 'josé@gmail.com', 'ana@empresa', 'ana@x.c']) assert.deepEqual(checkEmail(bad), { sure: true, suggestion: '' }, bad);
});

test('email: una sospecha se avisa, pero no se impide', () => {
  for (const [odd, maybe] of [['ana@gmail.co', 'ana@gmail.com'], ['ana@gmaik.com', 'ana@gmail.com'], ['ana@gmail.om', 'ana@gmail.com'], ['ana@iclouds.com', 'ana@icloud.com']]) assert.deepEqual(checkEmail(odd), { sure: false, suggestion: maybe }, odd);
});

test('email: las direcciones raras pero válidas no molestan', () => {
  for (const ok of ['', 'ana@gmail.com', ' Ana.Perez+3d@Gmail.com ', 'a@x.es', 'info@capacero3d.com', 'ana@mail.com', 'ana@ymail.com', 'ana@email.com', 'ana@hotmail.co.uk', 'ana@yahoo.com.mx', 'ana@hotmail.fr', 'ana@live.com', 'ana@gmx.es',
    'ana@empresa.co', 'ana@uni.edu.mx', 'ana@taller.barcelona', 'ana@correo.gal', 'ana@sub.dominio.eus', "o'neil@proton.me", 'ana@xn--espaa-rta.es', 'ana@empresa.xn--p1ai', 'ana_1@qq.com', 'ana@cloud.com', 'ana@me.com', 'ana@web.cat']) assert.equal(checkEmail(ok), null, ok);
});

test('dominio: solo se rechaza si es seguro que no existe o no admite correo', async () => {
  let asked;
  const dns = (body, ok = true) => async (url) => { asked = url; return { ok, json: async () => body }; };
  assert.equal(await domainReceives('ana@noexiste.es', dns({ Status: 3 })), false);
  assert.ok(!asked.includes('ana') && asked.includes('noexiste.es'), 'la dirección no sale');
  assert.equal(await domainReceives('a@x.es', dns({ Status: 0, Answer: [{ type: 15, data: '0 .' }] })), false);
  assert.equal(await domainReceives('a@x.es', dns({ Status: 0, Answer: [{ type: 15, data: '10 mx.x.es.' }] })), true);
  assert.equal(await domainReceives('a@x.es', dns({ Status: 0 })), true);
  assert.equal(await domainReceives('a@x.es', dns({ Status: 2 })), true);
  assert.equal(await domainReceives('a@x.es', dns({}, false)), true);
  assert.equal(await domainReceives('a@x.es', async () => { throw new Error('sin red'); }), true);
});
