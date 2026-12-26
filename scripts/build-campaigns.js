// Compila el compositor de campañas (src/campaign/editor.js) en un solo fichero, dist/panel/campanas.js, que carga el panel /admin.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await build({
  configFile: false, root, logLevel: 'warn', publicDir: false,
  build: { outDir: 'dist/panel', emptyOutDir: true, lib: { entry: path.join(root, 'src/campaign/editor.js'), formats: ['iife'], name: 'CapaCeroCampanas', fileName: () => 'campanas.js' } }
});
console.log('Compositor de campañas compilado');
