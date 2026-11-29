import { writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server only: lets context-eval.html write its A/B results into eval/ so they can be committed.
const saveContextEval: Plugin = {
  name: 'save-context-eval',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__save-context-eval', (req, res) => {
      if (req.method !== 'POST') return void res.writeHead(405).end();
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        writeFileSync('eval/context-ab.json', JSON.stringify(JSON.parse(body), null, 2) + '\n');
        res.writeHead(200).end('saved');
      });
    });
  },
};

export default defineConfig({
  plugins: [react(), saveContextEval],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  // The eval page ships too, so the landing page's "Open the eval" link works for judges.
  build: { rollupOptions: { input: { main: 'index.html', eval: 'eval.html' } } },
});
