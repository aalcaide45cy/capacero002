// Buscador general del panel contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración buscador (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64') });
  const { getPool } = await import('../api/_lib/db.js');
  const { sha256 } = await import('../api/_lib/adminSecurity.js');
  const { findData } = await import('../api/_lib/panel/search.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();

  test('buscador: pantallas, personas, vídeos y emails en una sola búsqueda', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);`);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es')`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES (1, $1, now() + interval '1 hour')`, [sha256(token)]);
    const view = async (p, query = {}, cookie = `__Host-cc_admin=${token}`) => {
      const out = { status: 200, body: null };
      const res = { setHeader() { return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
      await admin({ method: 'GET', query: { p, ...query }, headers: { host: 'www.capacero3d.com', cookie } }, res);
      return out;
    };
    assert.equal((await view('buscar', { q: 'x' }, '')).status, 303, 'sin sesión no se busca');

    // Sin ninguna tabla de datos: salen las pantallas y nada falla.
    let html = (await view('buscar')).body;
    assert.ok(html.includes('<h1>Buscar</h1>') && html.includes('Escribe un nombre, un correo') && html.includes('autofocus') && !html.includes('<h2>Pantallas</h2>'));
    html = (await view('buscar', { q: 'Copias' })).body;
    assert.ok(html.includes('1 resultado para «Copias»') && html.includes('<a href="/admin/settings/backups">') && html.includes('value="Copias"'));
    html = (await view('buscar', { q: '<b>"zz' })).body;
    assert.ok(html.includes('No hay nada con «&lt;b&gt;&quot;zz»') && !html.includes('<b>"zz'));
    assert.ok((await view('buscar', { q: '7' })).body.includes('Escribe al menos dos letras.'));

    await pool.query(`CREATE TABLE subscribers (id bigserial PRIMARY KEY, email text, first_name text, status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE videos (youtube_id text PRIMARY KEY, slug text, title text, published_at timestamptz, views bigint DEFAULT 0, hidden boolean DEFAULT false, is_featured boolean DEFAULT false, is_scheduled boolean DEFAULT false,
        is_short boolean DEFAULT false, extra jsonb NOT NULL DEFAULT '{}', key_tip text, delay_hold boolean DEFAULT false, yt_public boolean DEFAULT true);
      CREATE TABLE yt_members (channel_id text PRIMARY KEY, display_name text, highest_level_name text, status text NOT NULL DEFAULT 'active');
      CREATE TABLE email_campaigns (id bigserial PRIMARY KEY, subject text, started_at timestamptz);
      CREATE TABLE email_templates (id bigserial PRIMARY KEY, subject text);
      CREATE TABLE web_campaigns (id bigserial PRIMARY KEY, name text, active boolean DEFAULT false, deleted_at timestamptz);
      CREATE TABLE collaborations (id bigserial PRIMARY KEY, name text, email text, kind text, status text, created_at timestamptz DEFAULT now());
      CREATE TABLE models (id bigserial PRIMARY KEY, name text, sort_order int DEFAULT 0);
      CREATE TABLE dm_messages (id bigserial PRIMARY KEY, title text, position int DEFAULT 0, deleted_at timestamptz);`);
    await pool.query(`INSERT INTO subscribers (email, first_name, status) VALUES ('marta@x.es', 'Marta', 'active'), ('otro@x.es', 'Soporte <Juan>', 'unsubscribed'), ('100%@x.es', NULL, 'active');
      INSERT INTO subscribers (email) SELECT 'lote' || g || '@x.es' FROM generate_series(1, 12) g;
      INSERT INTO videos (youtube_id, slug, title, published_at, hidden) VALUES ('aaaaaaaaaaa', 'soportes', 'Soportes de árbol', now(), false), ('bbbbbbbbbbb', 'capa', 'La primera capa', now(), true);
      INSERT INTO yt_members (channel_id, display_name, highest_level_name, status) VALUES ('m1', 'Marta G', 'SOPORTE POR DISCORD', 'active'), ('m2', 'Pepe', 'APOYO', 'gone');
      INSERT INTO email_campaigns (subject, started_at) VALUES ('Tus soportes fallan', now()), ('Soportes sin enviar', NULL);
      INSERT INTO email_templates (subject) VALUES ('Soportes: lo que nadie cuenta');
      INSERT INTO web_campaigns (name, active, deleted_at) VALUES ('Guía de soportes', true, NULL), ('Soportes borrada', false, now());
      INSERT INTO collaborations (name, email, kind, status) VALUES ('Marca Soportes', 'hola@marca.es', 'marca', 'read');
      INSERT INTO models (name) VALUES ('Soporte de móvil');
      INSERT INTO dm_messages (title, deleted_at) VALUES ('Pregunta por soportes', NULL), ('Soportes viejo', now());`);

    const groups = await findData(pool, 'soporte');
    assert.deepEqual(groups.map((g) => [g.title, g.items.map((i) => i.label)]), [
      ['Suscriptores', ['otro@x.es']], ['Vídeos', ['Soportes de árbol']], ['Emails enviados', ['Tus soportes fallan']], ['Plantillas de email', ['Soportes: lo que nadie cuenta']],
      ['Campañas', ['Guía de soportes']], ['Colaboraciones', ['Marca Soportes']], ['Modelos', ['Soporte de móvil']], ['Mensajes privados', ['Pregunta por soportes']]], 'ni borradores sin enviar ni lo borrado');
    assert.deepEqual((await findData(pool, '100%')).map((g) => g.items.map((i) => i.label)), [['100%@x.es']], 'el % se busca tal cual, no como comodín');
    assert.deepEqual(await findData(pool, 'x'), [], 'con una letra no se busca en la base');
    const many = (await findData(pool, 'lote'))[0];
    assert.deepEqual([many.items.length, many.more], [8, '/admin/subscribers?q=lote&dias=0']);

    html = (await view('buscar', { q: 'marta' })).body;
    assert.ok(html.includes('2 resultados para «marta»') && html.includes('href="/admin/emails/stats?persona=1"') && html.includes('href="/admin/members?q=Marta%20G#miembros"') && html.includes('<small>SOPORTE POR DISCORD</small>'));
    html = (await view('buscar', { q: 'soporte' })).body;
    assert.ok(html.includes('Soporte &lt;Juan&gt; · de baja') && html.includes('href="/admin/campaigns/editor?id=1"') && html.includes('href="/admin/models?edit=1"') && html.includes('href="/admin/collaborations?s=read"'));
    assert.ok((await view('buscar', { q: 'lote' })).body.includes('Hay más. <a href="/admin/subscribers?q=lote&amp;dias=0">Verlos todos en Suscriptores</a>'));

    // Desde un vídeo encontrado se llega a la lista de Vídeos ya filtrada.
    html = (await view('videos', { q: 'Soportes de árbol' })).body;
    assert.ok(html.includes('Solo el vídeo con «Soportes de árbol»') && html.includes('Soportes de árbol</a>') && !html.includes('La primera capa'));
    assert.ok((await view('videos')).body.includes('La primera capa'));
    if (process.env.DUMP_HTML) fs.writeFileSync(process.env.DUMP_HTML, (await view('buscar', { q: 'soporte' })).body);
  });
}
