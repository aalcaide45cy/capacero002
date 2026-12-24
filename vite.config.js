import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

export default defineConfig({
  plugins: [react()],
  // El formulario de la newsletter aparece en Cloudflare (NEWSLETTER_FORM=1), que envía los emails, y en la producción de Vercel, que le pasa las altas.
  define: {
    __NEWSLETTER__: JSON.stringify(process.env.NEWSLETTER_FORM === '1' || process.env.VERCEL_ENV === 'production'),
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
