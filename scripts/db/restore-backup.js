// Vuelca una copia de seguridad en una base de datos NUEVA y vacía. Nunca escribe en una que ya tenga tablas.
//   BACKUP_KEY_FILE=clave.txt RESTORE_DATABASE_URL=postgres://... node scripts/db/restore-backup.js capacero3d-AAAA-MM-DD-HHMM.copia
// Sin RESTORE_DATABASE_URL solo comprueba que la copia se abre y cuenta sus filas. Detalle en docs/copias.md.
import fs from 'node:fs';
import { createECDH } from 'node:crypto';
import pg from 'pg';
import { open } from '../../api/_lib/backup/cipher.js';
import { gunzip, inspect, restore } from '../../api/_lib/backup/dump.js';

const { BACKUP_KEY_FILE, RESTORE_DATABASE_URL } = process.env, file = process.argv[2];
try {
  if (!file || !BACKUP_KEY_FILE) throw new Error('Uso: BACKUP_KEY_FILE=clave.txt [RESTORE_DATABASE_URL=...] node scripts/db/restore-backup.js <copia>');
  const source = gunzip(open(fs.readFileSync(file), fs.readFileSync(BACKUP_KEY_FILE, 'utf8'), createECDH));
  let result;
  if (RESTORE_DATABASE_URL) {
    const client = new pg.Client({ connectionString: RESTORE_DATABASE_URL });
    await client.connect();
    try { result = await restore(client, source); } finally { await client.end(); }
  } else result = await inspect(source);
  console.log(`${RESTORE_DATABASE_URL ? 'Restaurada' : 'Se abre bien'}: copia del ${result.at}`);
  console.table(result.counts);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
