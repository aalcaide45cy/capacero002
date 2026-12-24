// Rebotes: lectura de los avisos y recorrido con un buzón IMAP de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { classifyBounce, collectBounces, parseBounce } from '../api/_lib/newsletter/bounces.js';

const dsn = (to, status, reason, action = 'failed') => ['From: Mail Delivery System <mailer-daemon@example.com>', 'Subject: Entrega fallida: ñ', 'Content-Type: multipart/report; report-type=delivery-status', '',
  'Content-Type: message/delivery-status', '', 'Reporting-MTA: dns; mx.example.com', '', `Final-Recipient: rfc822; ${to}`, `Action: ${action}`, `Status: ${status}`, `Diagnostic-Code: smtp; ${reason}`, ''].join('\r\n');

test('clasifica por qué no llegó', () => {
  assert.equal(classifyBounce('5.1.1', '550 User unknown'), 'direccion');
  assert.equal(classifyBounce('', '550 5.7.1 Message rejected as spam'), 'spam');
  assert.equal(classifyBounce('5.7.1', '550 5.7.1 mailbox unavailable'), 'spam');
  assert.equal(classifyBounce('5.2.2', 'over quota'), 'lleno');
  assert.equal(classifyBounce(550, 'nope'), 'otro');
});

test('lee el informe estándar, el de Exim y descarta lo demás', () => {
  assert.deepEqual(parseBounce(dsn('<Ana@X.es>', '5.1.1', '550 5.1.1\r\n user unknown')), { email: 'ana@x.es', kind: 'direccion', reason: '5.1.1 550 5.1.1 user unknown' });
  assert.equal(parseBounce(dsn('ana@x.es', '4.4.1', 'sin respuesta', 'delayed')), null);
  assert.equal(parseBounce('From: postmaster@x.es\r\n\r\nHola'), null);
  assert.deepEqual(parseBounce('X-Failed-Recipients: leo@x.es\r\nSubject: Mail delivery failed\r\n\r\n  leo@x.es\r\n    host mx.x.es:\r\n    550 5.1.1 no such user\r\n').kind, 'direccion');
});

test('recorre el buzón sin modificarlo y no repite avisos', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imap-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-keyout', `${dir}/k`, '-out', `${dir}/c`], { stdio: 'ignore' });
  const mails = { 3: dsn('ana@x.es', '5.1.1', '550 5.1.1 user unknown'), 9: `${dsn('leo@x.es', '5.7.1', '550 5.7.1 spam')}\r\na5 OK esto no es el final\r\n` };
  const seen = [];
  let password = 'clave';
  const server = tls.createServer({ key: fs.readFileSync(`${dir}/k`), cert: fs.readFileSync(`${dir}/c`) }, (s) => {
    let auth = null;
    s.on('error', () => {});
    s.write('* OK listo\r\n');
    s.on('data', (d) => {
      const line = d.toString().trim();
      if (auth) { s.write(Buffer.from(line, 'base64').toString() === `\0hola@x.es\0${password}` ? `${auth} OK dentro\r\n` : `${auth} NO clave mala\r\n`); auth = null; return; }
      const [tag, ...rest] = line.split(' '), cmd = rest.join(' ');
      seen.push(cmd);
      if (cmd.startsWith('AUTHENTICATE')) { auth = tag; s.write('+ \r\n'); }
      else if (cmd.startsWith('EXAMINE')) s.write(`* 9 EXISTS\r\n* OK [UIDVALIDITY 77] ok\r\n${tag} OK [READ-ONLY]\r\n`);
      else if (cmd.startsWith('UID SEARCH')) { const from = Number(/UID (\d+):/.exec(cmd)[1]); const u = Object.keys(mails).filter(k => Number(k) >= from); s.write(`* SEARCH ${(u.length ? u : ['9']).join(' ')}\r\n${tag} OK\r\n`); }
      else if (cmd.startsWith('UID FETCH')) {
        const body = Buffer.from(mails[/FETCH (\d+)/.exec(cmd)[1]]), out = Buffer.concat([Buffer.from(`* 1 FETCH (UID 1 BODY[]<0> {${body.length}}\r\n`), body, Buffer.from(`)\r\n${tag} OK\r\n`)]);
        s.write(out.subarray(0, 70)); setTimeout(() => s.write(out.subarray(70)), 5); // llega partido
      }
    });
  });
  await new Promise(r => server.listen(0, 'localhost', r));
  const env = { SMTP_USER: 'hola@x.es', SMTP_PASS: 'clave', IMAP_HOST: 'localhost', IMAP_PORT: String(server.address().port), NODE_TLS_REJECT_UNAUTHORIZED: '0' };
  const before = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [k, v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v; server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  let state = {};
  const marked = [];
  const pool = { async query(sql, p) {
    if (sql.startsWith('SELECT value')) return { rows: [{ value: state }] };
    if (sql.startsWith('INSERT INTO settings')) { state = JSON.parse(p[1]); return { rows: [] }; }
    if (sql.startsWith('UPDATE email_deliveries')) { marked.push(p.slice(0, 2)); return { rows: [{ subscriber_id: 1 }] }; }
    return { rows: [] };
  } };
  assert.deepEqual(await collectBounces(pool), { skipped: 'sin envíos' });
  assert.deepEqual(await collectBounces(pool, { force: true }), { read: 2, bounced: 2, unknown: 0 });
  assert.deepEqual(marked, [['ana@x.es', 'direccion'], ['leo@x.es', 'spam']]);
  assert.equal(state.uid, 9);
  assert.deepEqual(await collectBounces(pool, { force: true }), { read: 0, bounced: 0, unknown: 0 });
  assert.ok(seen.every(c => /^(AUTHENTICATE PLAIN|EXAMINE INBOX|UID SEARCH |UID FETCH \d+ BODY\.PEEK)/.test(c)), 'solo órdenes de lectura');
  password = 'otra';
  await assert.rejects(collectBounces(pool, { force: true }), /clave mala/);
  assert.match(state.error, /clave mala/); assert.equal(state.uid, 9);
});
