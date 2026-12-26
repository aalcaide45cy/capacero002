// Copia de seguridad de principio a fin contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Hace la copia contra un Google Drive simulado, la abre con la clave, la vuelca en otra base vacía y compara las dos.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import pg from 'pg';
import { keyId, open, seal } from '../api/_lib/backup/cipher.js';
import { gunzip, gzip, inspect, restore } from '../api/_lib/backup/dump.js';

const newKey = () => {
  const e = crypto.createECDH('prime256v1'); e.generateKeys();
  return { pub: e.getPublicKey('base64'), text: `Clave de las copias: ${e.getPrivateKey().toString('hex').padStart(64, '0').match(/.{4}/g).join('-')}` };
};
const collect = async (it) => { const out = []; for await (const c of it) out.push(c); return Buffer.concat(out); };
const bytes = async function* (...parts) { for (const p of parts) yield Buffer.from(p); };

test('cifrado: solo abre la clave buena, y una copia cortada o tocada no se abre', async () => {
  const k = newKey(), text = crypto.randomBytes(2_500_000);
  const box = await collect(seal(bytes(text.subarray(0, 10), text.subarray(10)), k.pub));
  assert.ok(text.equals(await collect(open(box, k.text, crypto.createECDH))));
  assert.equal((await collect(open(await collect(seal(bytes(), k.pub)), k.text, crypto.createECDH))).length, 0);
  await assert.rejects(collect(open(box, newKey().text, crypto.createECDH)), /otra clave/);
  const touched = Buffer.from(box); touched[touched.length - 40] ^= 1;
  await assert.rejects(collect(open(touched, k.text, crypto.createECDH)), /dañada/);
  await assert.rejects(collect(open(box.subarray(0, 8 + 4 + box.readUInt32BE(8) + 4 + 1024 * 1024 + 16), k.text, crypto.createECDH)), /dañada|cortada/);
  await assert.rejects(collect(open(box, 'no es', crypto.createECDH)), /no es una clave/);
});

/** Google de mentira: permiso, carpeta, subida por partes, lista y borrado. */
function fakeGoogle() {
  const g = { files: [], folders: new Set(), calls: 0, fail: null };
  const reply = (status, body, headers) => new Response(body === null ? null : JSON.stringify(body), { status, headers });
  g.fetch = async (url, o = {}) => {
    g.calls++;
    const u = new URL(url), m = o.method || 'GET';
    if (g.fail === 'grant' && u.host === 'oauth2.googleapis.com') return reply(400, { error: 'invalid_grant' });
    if (u.host === 'oauth2.googleapis.com') return reply(200, { access_token: 'a' });
    if (g.fail === 'off') return reply(403, { error: { message: 'x', errors: [{ reason: 'accessNotConfigured' }], details: [{ reason: 'SERVICE_DISABLED' }] } });
    if (u.pathname.startsWith('/upload/')) {
      if (m === 'POST') { g.up = { ...JSON.parse(o.body), parts: [] }; return reply(200, {}, { location: 'https://www.googleapis.com/upload/drive/v3/files?sesion=1' }); }
      const [, a, b, total] = /bytes (\d+)-(\d+)\/(\d+|\*)/.exec(o.headers['Content-Range']);
      assert.equal(b - a + 1, o.body.length);
      assert.equal(Number(a), g.up.parts.reduce((n, p) => n + p.length, 0));
      g.up.parts.push(Buffer.from(o.body));
      if (total === '*') { assert.equal(o.body.length % (256 * 1024), 0); return reply(308, null); }
      const data = Buffer.concat(g.up.parts);
      assert.equal(data.length, Number(total));
      const file = { id: `f${g.files.length + 1}-${g.calls}`, name: g.up.name, size: String(data.length), md5Checksum: g.fail === 'md5' ? 'x' : crypto.createHash('md5').update(data).digest('hex'), createdTime: new Date().toISOString(), appProperties: g.up.appProperties, data };
      g.files.unshift(file);
      return reply(200, { ...file, data: undefined });
    }
    const id = u.pathname.split('/files/')[1];
    if (m === 'POST') { const f = `c${g.folders.size + 1}`; g.folders.add(f); return reply(200, { id: f }); }
    if (m === 'DELETE') { g.files = g.files.filter((f) => f.id !== id); return reply(204, null); }
    if (id) return g.folders.has(id) ? reply(200, { id, trashed: false }) : reply(404, {});
    return reply(200, { files: g.files.map((f) => ({ ...f, data: undefined })) });
  };
  return g;
}

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración copias (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64'), GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's' });
  const { getPool } = await import('../api/_lib/db.js');
  const { setMailTransport } = await import('../api/_lib/mail.js');
  const { KEEP, backupIfDue, isLate, patchState, readState, runBackup, saveDrive } = await import('../api/_lib/backup/run.js');

  test('copia, retención, avisos y restauración en otra base', async (t) => {
    const pool = getPool(), other = `copia_${crypto.randomBytes(4).toString('hex')}`;
    const target = new URL(URL_DB); target.pathname = `/${other}`;
    let client;
    t.after(async () => { await client?.end(); await pool.query(`DROP DATABASE IF EXISTS ${other}`); await pool.end(); });
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE sync_runs (id bigserial PRIMARY KEY, source text, status text, started_at timestamptz DEFAULT now(), error text);
      INSERT INTO admin_users (email) VALUES ('admin@x.es');`);
    // Estructura y plantillas de verdad: todas las migraciones que se sostienen sin el esquema inicial, que no está en el repositorio
    for (const f of fs.readdirSync(new URL('../db/migrations/', import.meta.url)).filter((f) => /^(001|003|006|010|01[4-9]|02\d|03[0-6]|047|048|049|050|052|053|055|056|057|058)_/.test(f)).sort()) await pool.query(fs.readFileSync(new URL(`../db/migrations/${f}`, import.meta.url), 'utf8'));
    // Y lo más difícil de copiar, junto
    await pool.query(`CREATE TYPE animo AS ENUM ('bien', 'así ''así');
      CREATE FUNCTION toca() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.n := coalesce(NEW.n, 0) + 1; RETURN NEW; END $$;
      CREATE TABLE "Rara tabla" (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, borrada int, "Con ""comillas""" text, j jsonb NOT NULL, arr text[], b bytea, ts timestamptz, d double precision, num numeric(20,6), a animo, n int,
        doble int GENERATED ALWAYS AS (n * 2) STORED, padre int REFERENCES "Rara tabla"(id), iv interval, CHECK (n < 100));
      ALTER TABLE "Rara tabla" DROP COLUMN borrada;
      CREATE INDEX ON "Rara tabla" (lower("Con ""comillas""")) WHERE n > 0;
      CREATE TABLE vacia (); CREATE SEQUENCE suelta INCREMENT 5; SELECT nextval('suelta'), nextval('suelta');
      INSERT INTO "Rara tabla" ("Con ""comillas""", j, arr, b, ts, d, num, a, n, padre, iv) VALUES
        (E'línea\\nnueva\\t"\\\\ 🐙 (),', 'null', ARRAY['a,b', NULL, '', '"'], '\\x00ff5c', '2026-03-29 02:30:00.123456+01', 0.1::float8 + 0.2, 123.456789, 'así ''así', 1, NULL, '1 mon -2 days 03:00'),
        ('', '{"a": [1, null]}', '{}', '', 'infinity', 'NaN', NULL, NULL, NULL, 1, NULL), (NULL, '"x"', NULL, NULL, NULL, '-0', 0, 'bien', 3, 2, NULL);
      INSERT INTO "Rara tabla" (j) VALUES ('1'); DELETE FROM "Rara tabla" WHERE id = 4;
      CREATE TRIGGER t1 BEFORE INSERT ON "Rara tabla" FOR EACH ROW EXECUTE FUNCTION toca();
      CREATE VIEW vista AS SELECT id, n FROM "Rara tabla";
      CREATE TABLE grande (id bigserial PRIMARY KEY, foto bytea, texto text);
      INSERT INTO grande (foto) SELECT decode(string_agg(md5(g::text || i::text), ''), 'hex') FROM generate_series(1, 3) g, generate_series(1, 260000) i GROUP BY g;
      INSERT INTO grande (texto) SELECT repeat(md5(i::text), 20) FROM generate_series(1, 5000) i;`);

    const g = fakeGoogle(), k = newKey(), mails = [];
    setMailTransport(async (m) => { mails.push(m); });
    const at = (s) => new Date(s), run = (s) => backupIfDue(pool, { f: g.fetch, now: at(s) });
    assert.deepEqual(await run('2026-12-27T03:00:00Z'), { skipped: 'sin configurar' });
    await patchState(pool, { publicKey: k.pub });
    await saveDrive(pool, { refreshToken: 'secreto', account: 'a@x.es' });
    assert.ok(!JSON.stringify(await readState(pool)).includes('secreto'));

    // Toca a partir de las 3 de Madrid y una vez al día
    assert.deepEqual(await run('2026-12-27T01:59:00Z'), { skipped: 'no toca' });
    const first = await run('2026-12-27T02:00:00Z');
    assert.equal(first.ok, true, first.error);
    assert.equal(first.name, 'capacero3d-2026-12-27-0300.copia');
    assert.ok(first.size > 8 * 1024 * 1024, 'tiene que ir en más de una parte');
    assert.ok(g.calls < 45, `peticiones: ${g.calls}`);
    assert.deepEqual(await run('2026-12-27T02:30:00Z'), { skipped: 'no toca' });
    assert.equal(g.files[0].appProperties.kid, await keyId(k.pub));
    assert.ok(!g.files[0].data.includes('admin@x.es'));

    // Se abre, se cuenta y se vuelca en otra base: tiene que quedar idéntica
    const read = () => gunzip(open(g.files[0].data, k.text, crypto.createECDH));
    assert.equal((await inspect(read())).counts.grande, 5003);
    await pool.query(`CREATE DATABASE ${other}`);
    client = new pg.Client({ connectionString: target.href });
    await client.connect();
    await restore(client, read());
    const { rows: tables } = await pool.query(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1`);
    assert.ok(tables.length > 20);
    for (const { relname } of tables) {
      // settings cambia al anotar el resultado de la propia copia
      const sql = `SELECT count(*)::int AS n, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM public."${relname}" x${relname === 'settings' ? ` WHERE key <> 'db_backup'` : ''}`;
      assert.deepEqual((await client.query(sql)).rows, (await pool.query(sql)).rows, relname);
    }
    const shape = `SELECT (SELECT json_agg(x ORDER BY x) FROM (SELECT indexdef x FROM pg_indexes WHERE schemaname = 'public') i) AS i,
      (SELECT json_agg(x ORDER BY x) FROM (SELECT conrelid::regclass || pg_get_constraintdef(oid) || conname x FROM pg_constraint WHERE connamespace = 'public'::regnamespace) c) AS c,
      (SELECT json_agg(x ORDER BY x) FROM (SELECT concat_ws(' ', table_name, column_name, data_type, column_default, is_nullable, identity_generation, generation_expression) x FROM information_schema.columns WHERE table_schema = 'public') k) AS k,
      (SELECT json_agg(x ORDER BY x) FROM (SELECT concat_ws(' ', sequencename, last_value, increment_by) x FROM pg_sequences WHERE schemaname = 'public') s) AS s,
      (SELECT json_agg(x ORDER BY x) FROM (SELECT pg_get_triggerdef(oid) x FROM pg_trigger WHERE NOT tgisinternal) t) AS t, pg_get_viewdef('vista'::regclass) AS v`;
    assert.deepEqual((await client.query(shape)).rows, (await pool.query(shape)).rows);
    await assert.rejects(restore(client, read()), /no está vacía/);

    // Se quedan las últimas 30, y otra clave no abre lo anterior
    const sample = g.files[0];
    g.files = Array.from({ length: KEEP + 2 }, (_, i) => ({ ...sample, id: `v${i}` }));
    assert.equal((await run('2026-12-28T04:00:00Z')).ok, true);
    assert.equal(g.files.length, KEEP); assert.notEqual(g.files[0].id, 'v0'); assert.equal(g.files.at(-1).id, `v${KEEP - 2}`);

    // Si falla: cuatro intentos por noche y un solo email. No se borra ninguna copia.
    g.fail = 'off';
    for (const m of ['00', '10', '20', '30']) assert.equal((await run(`2026-12-29T03:${m}:00Z`)).code, 'api_off');
    assert.deepEqual(await run('2026-12-29T04:00:00Z'), { alerted: true });
    assert.deepEqual(await run('2026-12-29T04:30:00Z'), { skipped: 'avisado' });
    assert.equal(mails.length, 1); assert.equal(mails[0].to, 'admin@x.es'); assert.match(mails[0].text, /28 de diciembre/);
    assert.equal(g.files.length, KEEP);
    assert.equal(isLate(await readState(pool), at('2026-12-29T18:00:00Z')), true);
    g.fail = 'grant';
    assert.equal((await run('2026-12-30T03:00:00Z')).code, 'reconnect');
    assert.deepEqual(await run('2026-12-30T03:30:00Z'), { alerted: true });
    g.fail = 'md5';
    assert.match((await runBackup(pool, { f: g.fetch, now: at('2026-12-31T03:00:00Z') })).error, /no coincide/);
    assert.equal(g.files.length, KEEP, 'la copia mala no se queda');

    // Dos a la vez: solo una. Y una que se cortó no bloquea la siguiente noche.
    g.fail = null;
    const both = await Promise.all([1, 2].map(() => runBackup(pool, { f: g.fetch, now: at('2026-12-31T04:00:00Z') })));
    assert.deepEqual(both.map((r) => Boolean(r.busy)).sort(), [false, true]);
    await patchState(pool, { runningAt: '2027-01-01T02:30:00Z' });
    assert.equal((await run('2027-01-01T03:00:00Z')).ok, true);
  });
}
