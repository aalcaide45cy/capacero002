// api/_lib/backup/dump.js - Convierte la base de datos entera (estructura y datos) en un flujo de texto, y al revés.
// Una línea JSON por elemento: primero la estructura, luego cada tabla ({"t":nombre}) con sus filas y al final el recuento.
// Las filas van en el formato de texto del propio Postgres, que conserva todos los tipos tal cual. No se carga nunca una tabla entera en memoria.

const q = (name) => `"${name.replace(/"/g, '""')}"`;
const enc = new TextEncoder();
const NOT_EXT = (cls, col) => `NOT EXISTS (SELECT 1 FROM pg_depend x WHERE x.classid = '${cls}'::regclass AND x.objid = ${col} AND x.deptype = 'e')`;

async function readSchema(db) {
  const all = async (sql) => (await db.query(sql)).rows;
  const ns = `(SELECT oid FROM pg_namespace WHERE nspname = 'public')`;
  const tables = await all(`SELECT c.relname AS name, has_table_privilege(c.oid, 'SELECT') AS readable,
      (SELECT json_agg(json_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'notnull', a.attnotnull, 'identity', a.attidentity, 'generated', a.attgenerated,
        'default', pg_get_expr(d.adbin, d.adrelid), 'bytes', a.atttypid = 'bytea'::regtype) ORDER BY a.attnum)
       FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS columns
    FROM pg_class c WHERE c.relnamespace = ${ns} AND c.relkind = 'r' AND ${NOT_EXT('pg_class', 'c.oid')} ORDER BY c.relname`);
  const odd = await all(`SELECT relname FROM pg_class c WHERE relnamespace = ${ns} AND relkind IN ('p', 'm', 'f') AND ${NOT_EXT('pg_class', 'c.oid')}`);
  if (odd.length) throw new Error(`Hay tablas de un tipo que la copia no sabe guardar: ${odd.map((t) => t.relname).join(', ')}`);
  const closed = tables.filter((t) => !t.readable);
  if (closed.length) throw new Error(`La web no tiene permiso para leer: ${closed.map((t) => t.name).join(', ')}`);
  return {
    extensions: (await all(`SELECT extname FROM pg_extension WHERE extname <> 'plpgsql' ORDER BY 1`)).map((r) => r.extname),
    enums: await all(`SELECT t.typname AS name, json_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid WHERE t.typnamespace = ${ns} GROUP BY 1 ORDER BY 1`),
    // Las de columnas identity las crea la propia tabla; el valor puede no ser legible y entonces manda el mayor de la tabla.
    sequences: await all(`SELECT s.sequencename AS name, s.data_type::text AS type, s.increment_by::text AS step, s.last_value::text AS last, o.relname AS "table", a.attname AS "column", coalesce(d.deptype = 'i', false) AS identity
      FROM pg_sequences s JOIN pg_class c ON c.relname = s.sequencename AND c.relnamespace = ${ns}
      LEFT JOIN pg_depend d ON d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')
      LEFT JOIN pg_class o ON o.oid = d.refobjid LEFT JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
      WHERE s.schemaname = 'public' ORDER BY 1`),
    functions: (await all(`SELECT pg_get_functiondef(p.oid) AS def FROM pg_proc p WHERE p.pronamespace = ${ns} AND p.prokind IN ('f', 'p') AND ${NOT_EXT('pg_proc', 'p.oid')} ORDER BY p.oid`)).map((r) => r.def),
    tables: tables.map(({ name, columns }) => ({ name, columns: columns || [] })),
    // Las claves ajenas van las últimas: necesitan que la otra tabla tenga ya su clave.
    constraints: await all(`SELECT c.relname AS "table", k.conname AS name, pg_get_constraintdef(k.oid) AS def FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
      WHERE c.relnamespace = ${ns} AND c.relkind = 'r' AND k.contype IN ('p', 'u', 'c', 'x', 'f') ORDER BY k.contype = 'f', c.relname, k.conname`),
    indexes: (await all(`SELECT pg_get_indexdef(i.indexrelid) AS def FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid WHERE c.relnamespace = ${ns} AND c.relkind = 'r'
      AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = i.indexrelid AND k.contype IN ('p', 'u', 'x')) ORDER BY 1`)).map((r) => r.def),
    views: await all(`SELECT c.relname AS name, pg_get_viewdef(c.oid) AS def FROM pg_class c WHERE c.relnamespace = ${ns} AND c.relkind = 'v' AND ${NOT_EXT('pg_class', 'c.oid')} ORDER BY c.oid`),
    triggers: (await all(`SELECT pg_get_triggerdef(t.oid) AS def FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relnamespace = ${ns} AND NOT t.tgisinternal ORDER BY 1`)).map((r) => r.def)
  };
}

const TARGET = 1024 * 1024; // texto que se pide a la base de cada vez

/** Líneas de la copia, en trozos de bytes. `counts` se va rellenando con las filas de cada tabla. */
export async function* dump(client, counts = {}) {
  // Una sola foto de la base: lo que cambie mientras se copia no la descuadra.
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await client.query(`SET LOCAL TimeZone = 'UTC'; SET LOCAL DateStyle = 'ISO'; SET LOCAL IntervalStyle = 'postgres'; SET LOCAL bytea_output = 'hex'; SET LOCAL statement_timeout = '60s'`);
    const schema = await readSchema(client);
    const line = (v) => enc.encode(JSON.stringify(v) + '\n');
    yield line({ v: 1, at: new Date().toISOString(), schema });
    for (const { name, columns } of schema.tables) {
      yield line({ t: name });
      counts[name] = 0;
      const heavy = columns.some((c) => c.bytes); // fotos y vídeos: de uno en uno
      await client.query(`DECLARE copia NO SCROLL CURSOR FOR SELECT fila__::text AS r FROM public.${q(name)} AS fila__`);
      for (let n = heavy ? 1 : 20; ;) {
        const { rows } = await client.query(`FETCH ${n} FROM copia`);
        if (!rows.length) break;
        counts[name] += rows.length;
        const bytes = enc.encode(rows.map((r) => JSON.stringify(r.r) + '\n').join(''));
        yield bytes;
        if (!heavy) n = Math.max(1, Math.min(1000, n * 5, Math.floor(rows.length * TARGET / bytes.length)));
      }
      await client.query('CLOSE copia');
    }
    yield line({ end: true, counts });
  } finally {
    await client.query('ROLLBACK').catch(() => {});
  }
}

export const gzip = (source) => stream(source, new CompressionStream('gzip'));
export const gunzip = (source) => stream(source, new DecompressionStream('gzip'));
async function* stream(source, transform) {
  const it = source[Symbol.asyncIterator]();
  const reader = new ReadableStream({
    async pull(c) { const { value, done } = await it.next(); if (done) c.close(); else c.enqueue(value); },
    async cancel() { await it.return?.(); }
  }).pipeThrough(transform).getReader();
  try {
    for (;;) { const { value, done } = await reader.read(); if (done) return; yield value; }
  } finally {
    await reader.cancel().catch(() => {});
    await it.return?.();
  }
}

async function* lines(source) {
  const dec = new TextDecoder();
  let rest = []; // trozos de la línea a medias: una foto ocupa muchos
  for await (const chunk of source) {
    const parts = dec.decode(chunk, { stream: true }).split('\n');
    for (let i = 0; i < parts.length - 1; i++) {
      rest.push(parts[i]);
      yield JSON.parse(rest.join(''));
      rest = [];
    }
    if (parts.at(-1)) rest.push(parts.at(-1));
  }
  if (rest.length) throw new Error('La copia está cortada');
}

/** Lee la copia entera sin volcarla en ningún sitio y comprueba que está completa. */
export async function inspect(source) {
  let at, name, end;
  const counts = {};
  for await (const v of lines(source)) {
    if (!at) at = v.at;
    else if (typeof v === 'string') counts[name]++;
    else if (v.end) end = v;
    else { name = v.t; counts[name] = 0; }
  }
  if (!end || JSON.stringify(end.counts) !== JSON.stringify(counts)) throw new Error('La copia no está completa: no coincide el número de filas');
  return { at, counts };
}

/** Vuelca una copia en una base VACÍA. Todo o nada: si algo falla, la base queda como estaba. Devuelve { at, counts }. */
export async function restore(client, source) {
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')`);
  if (rows[0].n) throw new Error('La base de destino no está vacía. La copia solo se vuelca en una base nueva, para no pisar nada.');
  await client.query('BEGIN');
  try {
    await client.query(`SET LOCAL TimeZone = 'UTC'; SET LOCAL DateStyle = 'ISO'; SET LOCAL check_function_bodies = off`);
    const run = async (list) => { for (const sql of list) await client.query(sql); };
    let first, table, batch = [], size = 0, end;
    const done = {};
    const flush = async () => {
      if (!batch.length) return;
      const cols = table.columns.filter((c) => !c.generated).map((c) => q(c.name));
      await client.query(`INSERT INTO public.${q(table.name)} (${cols}) OVERRIDING SYSTEM VALUE SELECT ${cols.map((c) => `(f.r).${c}`)} FROM (SELECT u::public.${q(table.name)} AS r FROM unnest($1::text[]) u OFFSET 0) f`, [batch]);
      done[table.name] += batch.length; batch = []; size = 0;
    };
    for await (const v of lines(source)) {
      if (!first) {
        first = v;
        const s = v.schema;
        await run([
          ...s.extensions.map((e) => `CREATE EXTENSION IF NOT EXISTS ${q(e)}`),
          ...s.enums.map((e) => `CREATE TYPE public.${q(e.name)} AS ENUM (${e.labels.map((l) => `'${l.replace(/'/g, "''")}'`)})`),
          ...s.sequences.filter((x) => !x.identity).map((x) => `CREATE SEQUENCE public.${q(x.name)} AS ${x.type} INCREMENT BY ${x.step}`),
          ...s.functions,
          ...s.tables.map((t) => `CREATE TABLE public.${q(t.name)} (${t.columns.map((c) => `${q(c.name)} ${c.type}${c.generated ? ` GENERATED ALWAYS AS (${c.default}) STORED` : c.identity ? ` GENERATED ${c.identity === 'a' ? 'ALWAYS' : 'BY DEFAULT'} AS IDENTITY` : c.default ? ` DEFAULT ${c.default}` : ''}${c.notnull ? ' NOT NULL' : ''}`)})`)
        ]);
      } else if (typeof v === 'string') {
        batch.push(v); size += v.length;
        if (batch.length >= 500 || size > 4 * TARGET) await flush();
      } else {
        await flush();
        if (v.end) { end = v; continue; }
        table = first.schema.tables.find((t) => t.name === v.t);
        done[v.t] = 0;
      }
    }
    if (!end || JSON.stringify(end.counts) !== JSON.stringify(done)) throw new Error('La copia no está completa: no coincide el número de filas');
    const s = first.schema;
    await run([
      ...s.constraints.map((c) => `ALTER TABLE public.${q(c.table)} ADD CONSTRAINT ${q(c.name)} ${c.def}`),
      ...s.indexes, ...s.views.map((v) => `CREATE VIEW public.${q(v.name)} AS ${v.def}`), ...s.triggers
    ]);
    for (const x of s.sequences) {
      if (x.table && !x.identity) await client.query(`ALTER SEQUENCE public.${q(x.name)} OWNED BY public.${q(x.table)}.${q(x.column)}`);
      const max = x.table ? `(SELECT max(${q(x.column)}) FROM public.${q(x.table)})` : 'NULL';
      const { rows: [{ v }] } = await client.query(`SELECT greatest(${max}, $1::bigint)::text AS v`, [x.last]);
      if (v !== null) await client.query('SELECT setval($1::regclass, $2::bigint)', [`public.${q(x.name)}`, v]);
    }
    await client.query('COMMIT');
    return { at: first.at, counts: done };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}
