# Copias de seguridad de la base de datos

Cada noche, a partir de las 3:00 de Madrid, el Worker guarda en el Google Drive del propietario una copia completa de la base (estructura y datos), comprimida y cifrada. Se conservan las últimas 30. Se maneja en `/admin/settings/backups`.

| Pieza | Qué hace |
| :--- | :--- |
| `api/_lib/backup/dump.js` | Base de datos a flujo de texto y al revés |
| `api/_lib/backup/cipher.js` | Cifrado (ECDH P-256, HKDF y AES-256-GCM) |
| `api/_lib/backup/drive.js` | Subida, lista y borrado en Drive |
| `api/_lib/backup/run.js` | Cuándo toca, reintentos, borrado de las viejas y aviso por email |
| `scripts/db/restore-backup.js` | Abrir o restaurar una copia |

- **Clave**: se crea en el navegador. El servidor solo guarda la mitad pública (`settings`, clave `db_backup`): puede cerrar copias, no abrirlas. Quien pierde la clave pierde las copias.
- **Permiso de Drive**: `drive.file`, solo los archivos que crea la web. En Google Cloud hacen falta la API de Google Drive activada y la app «En producción» (en pruebas el permiso caduca a los 7 días; el panel lo avisa).
- **Si falla**: lo intenta 4 veces, cada media hora. Si ninguna sale, manda un email al administrador y sale en Inicio del panel.
- **Límites gratis**: unos 350 MB por copia (50 peticiones por tarea en Cloudflare, partes de 8 MB). Lo que se lee cada noche cuenta en los 5 GB de salida al mes de Neon.
- Los secretos de Cloudflare no están en la copia. Sin `ADMIN_ENC_KEY` no valen los códigos del panel ni los enlaces de baja.

## Restaurar

1. Crear una base **nueva y vacía** (en Neon, un proyecto o una base nueva). El guion se niega a escribir en una que tenga tablas.
2. Descargar la copia de Drive y guardar la clave en un fichero fuera del repositorio.
3. `BACKUP_KEY_FILE=clave.txt RESTORE_DATABASE_URL=postgres://... node scripts/db/restore-backup.js <copia>`. Sin `RESTORE_DATABASE_URL` solo comprueba que se abre y cuenta las filas.
4. Crear los roles `app_web` y `migrator`, dar a `app_web` SELECT, INSERT, UPDATE y DELETE en las tablas y USAGE y SELECT en las secuencias, y cambiar `DATABASE_URL` en Cloudflare.

Prueba completa: `TEST_DATABASE_URL=<postgres de PRUEBA> node --test tests/backup.integration.test.js`.
