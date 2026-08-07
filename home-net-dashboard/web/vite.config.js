import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// During `npm run dev` (outside Docker) proxy /api to the collector on :4000.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
});
