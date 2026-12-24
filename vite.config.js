import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

export default defineConfig({
  plugins: [react()],
  // El formulario de la newsletter solo aparece donde el servidor puede enviar emails: la compilación de Cloudflare lleva NEWSLETTER_FORM=1.
  define: {
    __NEWSLETTER__: JSON.stringify(process.env.NEWSLETTER_FORM === '1'),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 3000,
    modulePreload: false,
  },
});
