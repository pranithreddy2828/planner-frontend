import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiDefault =
  process.env.VITE_API_URL ||
  process.env.BACKEND_URL ||
  'https://planner-backend-7gtn.onrender.com';

export default defineConfig({
  plugins: [react()],
  define: {
    __DEFAULT_API_URL__: JSON.stringify(apiDefault.trim().replace(/\/+$/, '')),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.DEV_BACKEND_URL || 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
    },
  },
});
