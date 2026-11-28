import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  // The eval page ships too, so the landing page's "Open the eval" link works for judges.
  build: { rollupOptions: { input: { main: 'index.html', eval: 'eval.html' } } },
});
