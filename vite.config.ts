import { writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server only: lets the eval pages write their results into eval/ so they can be committed.
const SAVABLE = new Set(['context-ab.json', 'context-ab2.json', 'photo-nano.json', 'photo-nano.after-fixes.json', 'results-rules-nano-gemma4.json', 'heldout-rules-nano-gemma4.json', 'heldout2-rules-nano.after-fixes-gemma4.json', 'photo-nano-gemma4.json', 'results-rules-nano-gemma4.after-fixes.json', 'heldout-rules-nano-gemma4.after-fixes.json', 'heldout2-rules-nano.after-fixes-gemma4.after-fixes.json', 'photo-nano-gemma4.after-fixes.json', 'photo-nano-gemma4.final.json', 'results-rules-nano.json', 'heldout-rules-nano.json', 'heldout2-rules-nano.json']);
const saveEval: Plugin = {
  name: 'save-eval',
  apply: 'serve',
  configureServer(server) {
    const save = (file: string) => (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => {
      if (req.method !== 'POST' || !SAVABLE.has(file)) return void res.writeHead(400).end();
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        writeFileSync(`eval/${file}`, JSON.stringify(JSON.parse(body), null, 2) + '\n');
        res.writeHead(200).end('saved');
      });
    };
    server.middlewares.use('/__save-context-eval', (req, res) => save('context-ab.json')(req, res));
    server.middlewares.use('/__save-eval', (req, res) => save(new URL(req.url ?? '', 'http://x').searchParams.get('file') ?? '')(req, res));
  },
};

export default defineConfig({
  plugins: [react(), saveEval],
  // Eval results written by the dev server must not reload the eval page mid-run.
  // EVAL_SERVER=1 turns off file watching and live reload, so long eval runs in the browser can't be interrupted by edits.
  server: process.env.EVAL_SERVER
    ? { port: 5173, strictPort: true, watch: null, hmr: false }
    : { port: 5173, strictPort: true, watch: { ignored: ['**/eval/*.json'] } },
  preview: { port: 4173, strictPort: true },
  // The eval page ships too, so the landing page's "Open the eval" link works for judges.
  build: { rollupOptions: { input: { main: 'index.html', eval: 'eval.html' } } },
});
