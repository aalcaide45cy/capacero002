import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

export default defineConfig({
  plugins: [react()],
  // El formulario de la newsletter solo aparece cuando el servidor puede enviar emails (variables SMTP_* en Vercel).
  define: {
    __NEWSLETTER__: JSON.stringify(Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)),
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
