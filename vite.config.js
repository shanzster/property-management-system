import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    proxy: {
      // The Node API (server/summarize.mjs) runs on 8787 via `npm run api`.
      '/api': { target: 'http://localhost:8787', changeOrigin: true },
    },
  },
});
